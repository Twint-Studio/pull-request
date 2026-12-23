const specials = new Set("().*{}+?[]^$\\!".split(""));
const windows = process.platform === "win32";
const ANY = Symbol("any");

function escape(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalize(contents) {
  let result = "";

  for (let index = 0; index < contents.length; index += 1) {
    const char = contents[index];
    if (char !== "\\") {
      result += char;
      continue;
    }

    const next = contents[index + 1];
    if (next === undefined) result += "\\\\";
    else {
      if (specials.has(next)) result += "\\";
      result += next;
      index += 1;
    }
  }

  return result;
}

function unescape(pattern) {
  return pattern.replace(/\\(.)/g, "$1");
}

function split(value) {
  return value.split(/\/+/);
}

function dots(part) {
  return part === "." || part === "..";
}

function classify(segment, start) {
  let index = start + 1;

  if (segment[index] === "]") index += 1;
  else if (segment[index] === "!") index += 1;

  for (; index < segment.length; index += 1) {
    if (segment[index] === "\\") index += 1;
    else if (segment[index] === "]") break;
  }

  if (index >= segment.length) return null;

  let contents = normalize(segment.slice(start + 1, index));
  if (contents.startsWith("!")) contents = `^${contents.slice(1)}`;
  contents = contents.replace(/^(\^?)\]/, "$1\\]");

  try {
    new RegExp(`[${contents}]`);
  } catch {
    return null;
  }

  return { source: `[${contents}]`, end: index };
}

function atom(segment, fold) {
  let source = "", magic = false;

  for (let index = 0; index < segment.length; ) {
    const char = segment[index];

    if (char === "\\" && !windows) {
      const next = segment[index + 1];
      if (next === undefined) {
        source += "\\\\";
        index += 1;
      } else {
        source += escape(next);
        index += 2;
      }
    } else if (char === "*") {
      while (segment[index + 1] === "*") index += 1;
      source += "[^/]*";
      magic = true;
      index += 1;
    } else if (char === "?") {
      source += "[^/]";
      magic = true;
      index += 1;
    } else if (char === "[") {
      const group = classify(segment, index);
      if (group) {
        source += group.source;
        magic = true;
        index = group.end + 1;
      } else {
        source += "\\[";
        index += 1;
      }
    } else {
      source += escape(char);
      index += 1;
    }
  }

  if (!magic) {
    const literal = unescape(segment);
    return fold ? (file) => file.toLowerCase() === literal.toLowerCase() : (file) => file === literal;
  }

  const regex = new RegExp(`^${source}$`, fold ? "i" : "");
  return (file) => file !== "" && !dots(file) && regex.test(file);
}

function walk(file, pattern) {
  if (pattern.length === 0) return file.length === 0 || (file.length === 1 && file[0] === "");

  const head = pattern[0];

  if (head === ANY) {
    let rest = pattern;
    while (rest[0] === ANY) rest = rest.slice(1);

    if (rest.length === 0) {
      if (file.length === 0) return false;
      return file.every((part) => !dots(part));
    }

    for (let size = 0; ; size += 1) {
      if (walk(file.slice(size), rest)) return true;
      if (size >= file.length || dots(file[size])) return false;
    }
  }

  if (file.length === 0) return false;
  if (!head(file[0])) return false;

  return walk(file.slice(1), pattern.slice(1));
}

function matcher(glob) {
  const normalized = (windows ? glob.replace(/\\/g, "/") : glob).replace(/^(\.\/)+/, "");
  const prefix = normalized.replace(/\/+$/, "");

  if (normalized.trim() === "") return (file) => file === "" || file.startsWith(`${prefix}/`);

  const pattern = split(normalized.trim()).map((part) => part === "**" ? ANY : atom(part, windows));
  const parts = (file) => split(windows ? file.replace(/\\/g, "/") : file);

  if (/[?*\[\]]/.test(normalized)) return (file) => walk(parts(file), pattern);

  return (file) => walk(parts(file), pattern) || file.startsWith(`${prefix}/`);
}

function parse(input) {
  const patterns = [];

  for (const line of input.split(/\r?\n/)) {
    let pattern = line.trim();
    if (!pattern) continue;

    let negate = false;

    while (pattern.startsWith("!")) {
      negate = !negate;
      pattern = pattern.slice(1).trim();
    }

    if (!pattern) continue;

    patterns.push({ negate, match: matcher(pattern) });
  }

  return patterns;
}

function accept(file, patterns) {
  let included = false;

  for (const pattern of patterns) {
    if (pattern.negate) included = included && !pattern.match(file);
    else included = included || pattern.match(file);
  }

  return included;
}

module.exports = {
  matcher,
  parse,
  accept
};
