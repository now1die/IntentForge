import toInt from './to-int.js';
var chunkOffset = /([\+\-]|\d\d)/gi;
var matchShortOffset = /Z|[+-]\d\d(?::?\d\d)?/gi;
function offsetFromString(matcher, string) {
    var matches = (string || '').match(matcher),
        chunk,
        parts,
        minutes;

    if (matches === null) {
        return null;
    }

    chunk = matches[matches.length - 1] || [];
    parts = (chunk + '').match(chunkOffset) || ['-', 0, 0];
    minutes = +(parts[1] * 60) + toInt(parts[2]);

    if (
        toInt(parts[2]) > 59 ||
        (parts[0] === '+' ? minutes > 14 * 60 : minutes > 12 * 60)
    ) {
        return null;
    }

    return minutes === 0 ? 0 : parts[0] === '+' ? minutes : -minutes;
}
export default input => offsetFromString(matchShortOffset, input);
