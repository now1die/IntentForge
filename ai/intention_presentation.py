"""Typed, source-bound links between the shipped engine's observable evidence."""
from analysis_evidence.contract import Span
from analysis_evidence.identity import SourceIdentity, analysis_identity, candidate_identity, source_revision
from analysis_evidence.intelligence_contract import EvidenceItem, EvidenceNetwork, EvidenceRelation
from analysis_evidence.source_map import SourceMap


def presentation(source, profile, mode, requirement, result):
    revision = source_revision(source)
    mapper = SourceMap(source, "main.mc")
    items = [EvidenceItem(id="source",kind="source",modality="observation",
                          label="Source admitted by the compiler" if result["compiler_valid"] else
                          "Compiler diagnostics on the original source",provider="mini-c-compiler")]
    relations = []
    if requirement:
        inputs = len(requirement.get("examples", []))
        label = "Explicit expression" if mode == "explicit" else "User description" if mode == "natural_language" else f"{inputs} supplied examples"
        items.append(EvidenceItem(id="requirement",kind="requirement",modality="assumption",label=label,provider="user"))
    for row in result.get("evidence", [])[:12]:
        item_id = f"source:{len(items)}"
        items.append(EvidenceItem(id=item_id,kind="observation",modality="observation",label=row["detail"],
                                  provider=row["kind"],span=evidence_span(mapper,row.get("span"))))
        relations.append(EvidenceRelation(source="source",target=item_id,kind="supports"))
    for candidate in result["candidates"][:12]:
        digest = candidate_identity(revision,source_revision(candidate["proposed_code"]))
        key = candidate["id"]
        candidate_node = f"candidate:{digest}"
        hypothesis = f"hypothesis:{digest}"
        items.extend([
            EvidenceItem(id=hypothesis,kind="hypothesis",modality="assumption",label=candidate["hypothesis"],
                         provider="intention-engine",candidate=key),
            EvidenceItem(id=candidate_node,kind="candidate",modality="may",label=candidate["category"],
                         provider="intention-engine",candidate=key),
        ])
        relations.append(EvidenceRelation(source=hypothesis,target=candidate_node,kind="supports"))
        if requirement:
            relations.append(EvidenceRelation(source="requirement",target=hypothesis,kind="requires"))
        for relation, evidence in (("supports",candidate.get("evidence", [])),
                                   ("contradicts",candidate.get("counter_evidence", []))):
            for fact in evidence[:8]:
                ref = f"fact:{len(items)}"
                items.append(EvidenceItem(id=ref,kind="contradiction" if relation=="contradicts" else "observation",
                                          modality="observation" if fact["kind"]=="COMPILER_DIAGNOSTIC" else "may",
                                          label=fact["detail"],provider=fact["kind"],candidate=key,
                                          span=evidence_span(mapper,fact.get("span"))))
                relations.append(EvidenceRelation(source=ref,target=hypothesis,kind=relation))
        for edit in candidate["edits"][:8]:
            ref = f"edit:{len(items)}"
            items.append(EvidenceItem(id=ref,kind="source",modality="observation",label="Proposed edit location",
                                      provider="intention-engine",candidate=key,span=evidence_span(mapper,edit["span"])))
            relations.append(EvidenceRelation(source=candidate_node,target=ref,kind="changes"))
        validation = f"compiler:{digest}"
        items.append(EvidenceItem(id=validation,kind="validation",modality="observation",candidate=key,
                                  label="Candidate passed compiler validation" if candidate["compiler_valid"] else
                                  "Candidate did not pass compiler validation",provider="mini-c-compiler"))
        relations.append(EvidenceRelation(source=validation,target=candidate_node,
                                          kind="validates" if candidate["compiler_valid"] else "contradicts"))
    decision = result["decision"]
    if decision == "AMBIGUOUS" or result.get("recommendation") == "ABSTAIN" or not result["candidates"]:
        label = ("Multiple plausible interpretations; another discriminating example may help." if decision == "AMBIGUOUS"
                 else "Analysis made no recommendation from the available evidence.")
        items.append(EvidenceItem(id="decision",kind="abstention",modality="observation",label=label,provider="intention-engine"))
        relations.append(EvidenceRelation(source="source",target="decision",kind="unknown"))
        if mode == "code_only" and not requirement and result["compiler_valid"]:
            items.append(EvidenceItem(id="missing-requirement",kind="assumption",modality="unsupported",
                                      label="No expected behavior supplied. Provide an input and expected output or a requirement.",
                                      provider="intention-engine"))
            relations.append(EvidenceRelation(source="decision",target="missing-requirement",kind="requires"))
    return EvidenceNetwork(source=SourceIdentity(language="mini-c",file=mapper.file,revision=revision),
                           analysis=analysis_identity(revision,str(profile),[mode,requirement]),items=items,relations=relations)


def evidence_span(mapper, value):
    if not value:
        return None
    start,end=value["start"]["offset"],value["end"]["offset"]
    if not 0 <= start <= end < len(mapper.byte_offsets):
        return None
    return Span(file=mapper.file,start=mapper.position(start),end=mapper.position(end))
