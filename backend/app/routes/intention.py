"""Versioned analysis endpoint. The existing correction APIs are independent."""

from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, model_validator

from ai.behavior_oracle import program_identity
from ai.guided_evidence import conflicting_expectations
from ai.intention_context import ContextLimit, Example, MAX_SOURCE, Requirement, UnsupportedContext
from ai.intention_engine import analyze_intention
from ai.intention_learning import load_expanded_ranker
from ai.intention_ranker import load_ranker
from ai.intention_v3_ranker import load_generalized_ranker
from ai.intention_requirements import InvalidRequirement
from ai.intention_presentation import presentation
from ai.intention_phase15 import PROFILE as ARITHMETIC_PROFILE, experiment
from ai.intention_phase15_bounded import PROFILE as BOUNDED_PROFILE, experiment_bounded
from ai.intention_phase15_contractual import PROFILE as CONTRACTUAL_PROFILE, experiment_contractual
from ai.intention_phase15_semantic import PROFILE as SEMANTIC_PROFILE, experiment_semantic
from analysis_evidence.contract import Span
from analysis_evidence.identity import candidate_identity, source_revision
from analysis_evidence.intelligence_contract import EvidenceNetwork
from ai.limit_diagnostics import LimitEvent, capture_limits
from ai.specification import Domain, InvalidSpecification, PartialInputs


router = APIRouter(tags=["intention"])
Scalar = Annotated[StrictInt, Field(ge=-2_147_483_648, le=2_147_483_647)] | StrictBool
Revision = Annotated[str, Field(pattern=r"^[0-9a-f]{64}$")]


class ExampleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    args: list[Scalar] = Field(max_length=16)
    expected_return: Scalar


class RequirementRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    function: str | None = Field(default=None, max_length=80, pattern=r"^[A-Za-z_][A-Za-z_0-9]*$")
    description: str | None = Field(default=None, max_length=400)
    return_expression: str | None = Field(default=None, min_length=1, max_length=160)
    condition: str | None = Field(default=None, min_length=1, max_length=160)
    return_ordinal: int | None = Field(default=None, ge=1, le=3000, strict=True)
    condition_ordinal: int | None = Field(default=None, ge=1, le=3000, strict=True)
    examples: list[ExampleRequest] = Field(default_factory=list, max_length=12)

    @model_validator(mode="after")
    def selectors_require_expressions(self):
        if self.return_ordinal is not None and self.return_expression is None and not self.description:
            raise ValueError("A return ordinal needs a return requirement.")
        if self.condition_ordinal is not None and self.condition is None and not self.description:
            raise ValueError("A condition ordinal needs a condition requirement.")
        return self

    def to_domain(self) -> Requirement:
        return Requirement(**self.model_dump(exclude={"examples"}),
                           examples=tuple(Example(tuple(example.args), example.expected_return) for example in self.examples))


class IntentionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str = Field(max_length=MAX_SOURCE)
    requirement: RequirementRequest | None = None
    include_context: bool = False
    include_presentation: bool = Field(default=False, strict=True)
    include_limit_diagnostics: bool = Field(default=False, strict=True)
    include_experiment: bool = Field(default=False, strict=True)
    experiment_profile: Literal[ARITHMETIC_PROFILE, SEMANTIC_PROFILE, CONTRACTUAL_PROFILE, BOUNDED_PROFILE] = ARITHMETIC_PROFILE
    input_domain: Domain | None = None
    partial_inputs: PartialInputs = ()
    engine_version: Literal[2, 3, 4, 5, 55, 6, 65, 7, 75, 8, 85, 9, 95, 10, 105, 11, 115, 12, 13] = 2
    mode: Literal["code_only", "natural_language", "explicit", "examples"] | None = None

    @model_validator(mode="after")
    def enforce_mode(self):
        requirement = self.requirement
        if self.engine_version >= 3 and self.mode is None:
            raise ValueError("Choose an analysis mode for engine version 3 or later.")
        if self.mode == "code_only" and requirement is not None:
            raise ValueError("Code-only analysis accepts source alone.")
        if self.mode == "natural_language" and (
            not requirement or not requirement.description or requirement.return_expression is not None or requirement.condition is not None
        ):
            raise ValueError("Natural-language analysis accepts a description without an explicit expression.")
        if self.engine_version not in {8, 85, 9, 95, 10, 105, 11, 115, 12, 13} and self.model_fields_set & {"input_domain", "partial_inputs"}:
            raise ValueError("Input domains and partial inputs require Phase 8.")
        if (self.input_domain is not None or self.partial_inputs) and (not requirement or not requirement.function):
            raise ValueError("Select a Phase 8 function to use a domain or partial inputs.")
        if self.mode == "examples" and (
            self.engine_version not in {7, 75, 8, 85, 9, 95, 10, 105, 11, 115, 12, 13} or not requirement or not requirement.function
            or not (requirement.examples or self.engine_version in {8, 85, 9, 95, 10, 105, 11, 115, 12, 13} and self.partial_inputs)
            or requirement.return_expression or requirement.condition or requirement.description
        ):
            raise ValueError("Phase 7 examples mode requires an entry point and supplied expected outputs.")
        if self.engine_version in {7, 75, 8, 85, 9, 95, 10, 105, 11, 115, 12, 13} and requirement and conflicting_expectations(
            (row.args, row.expected_return) for row in requirement.examples
        ):
            raise ValueError("The same input has conflicting expected outputs.")
        if self.mode == "explicit" and (
            not requirement or requirement.description is not None or not (requirement.return_expression or requirement.condition)
        ):
            raise ValueError("Explicit analysis needs a return expression or condition without a description.")
        return self


class ExperimentEdit(BaseModel):
    model_config = ConfigDict(extra="allow")

    span: Span
    replacement: str
    action: str
    evidence: list[str] | None = None


class ExperimentCandidate(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: Revision
    source: str
    revision: Revision | None = None
    cost: int = Field(ge=0)
    edits: list[ExperimentEdit]
    validation: Literal[
        "compiler_valid_and_static_agreement",
        "compiler_valid_and_static_contract_structure",
        "compiler_valid_and_static_contract_and_examples",
    ]


class ExperimentVector(BaseModel):
    arguments: list[Scalar]
    expected: Scalar


class ExperimentReport(BaseModel):
    # Fields specific to a historical profile stay in its original JSON shape.
    model_config = ConfigDict(extra="allow")

    profile: Literal[ARITHMETIC_PROFILE, SEMANTIC_PROFILE, CONTRACTUAL_PROFILE, BOUNDED_PROFILE]
    revision: Revision
    status: str
    trials: int = Field(ge=0)
    analysis: Revision | None = None
    entry: str | None = None
    vectors: list[ExperimentVector] | None = None
    candidates: list[ExperimentCandidate]

    @model_validator(mode="after")
    def verify_candidate_bindings(self):
        for candidate in self.candidates:
            revised = source_revision(candidate.source)
            if candidate.revision is not None and candidate.revision != revised:
                raise ValueError("Experiment candidate revision differs from its source.")
            if candidate.id != candidate_identity(self.revision, revised):
                raise ValueError("Experiment candidate does not belong to the original revision.")
        return self


class IntentionResponse(BaseModel):
    limit_diagnostics: list[LimitEvent] | None = None
    presentation: EvidenceNetwork | None = None
    experiment: ExperimentReport | None = None
    finding: str
    decision: str
    ranking: str
    compiler_valid: bool
    behavioral_status: str
    diagnostics: list[dict[str, Any]]
    evidence: list[dict[str, Any]]
    notes: list[str]
    attempts: int
    candidates: list[dict[str, Any]]
    context: dict[str, Any] | None
    requirement_status: str | None = None
    recommendation: str | None = None
    structural_scan: dict[str, Any] | None = None
    source_fingerprint: str | None = None
    program_analysis: dict[str, Any] | None = None
    guided_evidence: Literal["POSSIBLE_REPAIR", "INSUFFICIENT_SPECIFICATION"] | None = None


@router.post("/v1/intention-analysis", response_model=IntentionResponse, response_model_exclude_unset=True)
def intention_analysis(request: IntentionRequest) -> dict:
    if not request.include_limit_diagnostics:
        return analyze_request(request)
    with capture_limits() as events:
        result = analyze_request(request)
        result["limit_diagnostics"] = list(events)
        return result


def analyze_request(request: IntentionRequest) -> dict:
    expanded = None
    if request.engine_version in {5, 55, 6, 65, 7, 75, 8, 85, 9, 95, 10, 105, 11, 115, 12, 13}:
        ranker, status = None, f"V{request.engine_version}_DETERMINISTIC"
    elif request.engine_version >= 3:
        ranker = None
        expanded, status = load_generalized_ranker(request.engine_version)
    elif request.mode is None:
        ranker, status = load_ranker()
    else:
        ranker = None
        expanded, status = load_expanded_ranker()
    requirement = request.requirement.to_domain() if request.requirement else None
    examples = requirement.examples if request.mode == "examples" else ()
    entry = requirement.function if requirement and (examples or request.engine_version in {8, 85, 9, 95, 10, 105, 11, 115, 12, 13}) else None
    try:
        result = analyze_intention(request.code, None if request.mode == "examples" else requirement, ranker=ranker, ranking_status=status,
                                   enhanced=request.mode is not None, expanded_ranker=expanded,
                                   generalized=request.engine_version >= 3, phase35=request.engine_version == 4,
                                   phase5=request.engine_version == 5, phase55=request.engine_version == 55,
                                   phase6=request.engine_version == 6, phase65=request.engine_version == 65,
                                   phase7=request.engine_version == 7, phase75=request.engine_version == 75, phase6_entry=entry, phase6_examples=examples,
                                   phase6_graph=request.include_context, phase8=request.engine_version in {8, 85, 9, 95, 10, 105, 11, 115, 12, 13},
                                   phase8_domain=request.input_domain, phase8_partial=request.partial_inputs,
                                   phase85=request.engine_version == 85, phase9=request.engine_version == 9, phase95=request.engine_version == 95, phase10=request.engine_version == 10,
                                   phase105=request.engine_version == 105, phase11=request.engine_version == 11, phase115=request.engine_version == 115, phase12=request.engine_version == 12, phase13=request.engine_version == 13)
    except (InvalidRequirement, InvalidSpecification, UnsupportedContext) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (ContextLimit, RecursionError) as exc:
        raise HTTPException(status_code=413, detail="The program exceeds the intention-analysis token or nesting limit.") from exc
    response = result.to_dict(include_context=request.include_context)
    if request.engine_version in {5, 55, 6, 65, 7, 75, 8, 85, 9, 95, 10, 105, 11, 115, 12, 13}:
        response["source_fingerprint"] = program_identity(request.code)
    if request.engine_version in {7, 75, 8, 85, 9, 95, 10, 105, 11, 115, 12, 13} and request.requirement and (request.requirement.examples or request.partial_inputs):
        response["guided_evidence"] = "POSSIBLE_REPAIR" if result.candidates else "INSUFFICIENT_SPECIFICATION"
        if response["finding"] == "HEURISTIC_SUSPICION":
            response["finding"] = response["guided_evidence"]
        response["recommendation"] = "ABSTAIN"
    if request.include_presentation:
        response["presentation"] = presentation(request.code, request.engine_version, request.mode,
                                                request.requirement.model_dump() if request.requirement else None, response)
    if request.include_experiment:
        if request.experiment_profile == BOUNDED_PROFILE:
            response["experiment"] = experiment_bounded(request.code, entry, requirement,
                                                        request.input_domain, request.partial_inputs)
        elif request.experiment_profile == CONTRACTUAL_PROFILE:
            response["experiment"] = experiment_contractual(request.code, entry, requirement,
                                                            request.input_domain, request.partial_inputs)
        elif request.experiment_profile == SEMANTIC_PROFILE:
            if request.mode in {"code_only", "examples"} and request.input_domain is None and not request.partial_inputs:
                response["experiment"] = experiment_semantic(request.code, entry, examples)
            else:
                response["experiment"] = {"profile": SEMANTIC_PROFILE, "revision": program_identity(request.code),
                                          "status": "unsupported_experimental_requirement", "decision": "ABSTAIN",
                                          "trials": 0, "candidates": [], "probes": [], "hypotheses": []}
        else:
            response["experiment"] = experiment(request.code, entry, requirement.examples if requirement else ())
    response.setdefault("requirement_status", None)
    return response
