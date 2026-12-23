const { matcher, parse, accept } = require("../src/glob");
const assert = require("node:assert/strict");
const { test } = require("node:test");

const cases = [
  ["a/b", "a/b", true],
  ["a/b", "a/b/", true],
  ["a/b", "a/b/c", true],
  ["a/**", "a", false],
  ["a/**", "a/", true],
  ["a/**", "a/b", true],
  ["**/foo", "foo", true],
  ["**/foo", "a/foo", true],
  ["**/foo", "a/bar", false],
  ["a/**/c", "a/c", true],
  ["a/**/c", "a/b/c", true],
  ["a/**/c", "a/b/d", false],
  ["a/**/b", "a/b", true],
  ["a/**/b", "a/x/y/b", true],
  ["**", "a/b", true],
  ["**/**", "a", true],
  ["**", "", true],
  ["*", "", false],
  ["a/*", "a/", false],
  ["*.js", "x.js", true],
  ["*.js", "src/x.js", false],
  ["*", ".eslintrc", true],
  ["a?", "ab", true],
  ["a?", "a/b", false],
  ["[ab]", "b", true],
  ["[!ab]", "b", false],
  ["[!ab]", "c", true],
  ["[]]", "]", true],
  ["[z-a]", "[z-a]", true],
  ["a[", "a[", true],
  ["**/x", "a/.hidden/x", true],
  ["a/**", "a/./b", false],
  ["a/./b", "a/./b", true],
  ["a\\*b", "a*b", true],
  ["a\\*b", "axb", false],
  ["a\\\\b", "a\\b", true],
  ["./a", "a", true],
  ["a/", "a", false],
  ["a", "a/", true],
  ["generated/**", "generated/tmp/x", true],
  ["generated/**", "generated", false],
  ["generated", "generated/x/y", true],
  ["generated/", "generated/x", true],
  ["generated", "generatedx", false],
  ["foo bar", "foo bar/baz", true],
  ["**/*.js", "src/deep/file.js", true],
  ["src/**/*.js", "src/file.js", true],
  ["a/**/**/b", "a/b", true],
  ["a/**/b/**", "a/b", false],
  ["a/**/b/**", "a/b/c", true],
];

test("matcher matches paths like the previous minimatch setup", () => {
  for (const [pattern, file, expected] of cases) {
    assert.equal(
      matcher(pattern)(file),
      expected,
      `pattern ${JSON.stringify(pattern)} against ${JSON.stringify(file)}`
    );
  }
});

test("parse skips blank lines and handles CRLF input", () => {
  const patterns = parse("a\r\n\r\n!\r\nb\r\n");
  assert.equal(patterns.length, 2);
  assert.equal(accept("b", patterns), true);
});

test("parse trims whitespace around patterns", () => {
  const patterns = parse("  a  ");
  assert.equal(accept("a", patterns), true);
});

test("negated patterns exclude matches that were included before them", () => {
  const patterns = parse("generated/**\n!generated/tmp/**");
  assert.equal(accept("generated/x", patterns), true);
  assert.equal(accept("generated/tmp/y", patterns), false);
  assert.equal(accept("other", patterns), false);
});

test("negation toggles and order matters", () => {
  assert.equal(accept("a", parse("a\n!a")), false);
  assert.equal(accept("a", parse("!a\na")), true);
  assert.equal(accept("a", parse("!!a")), true);
  assert.equal(accept("a", parse("!a")), false);
  assert.equal(accept("b", parse("!a")), false);
});

test("multiple include patterns are OR-ed", () => {
  const patterns = parse("a/**\nb");
  assert.equal(accept("a/x", patterns), true);
  assert.equal(accept("b", patterns), true);
  assert.equal(accept("c", patterns), false);
});
