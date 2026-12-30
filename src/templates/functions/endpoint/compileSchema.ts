import { compile } from "json-schema-to-typescript";

type Schema = Record<string, unknown>;

/** 型の形に影響しない、または空オブジェクトの判定そのものに使うキーワード */
const EMPTY_OBJECT_KEYWORDS = new Set([
  "type",
  "properties",
  "additionalProperties",
  "title",
  "description",
]);

/** 値がスキーマ、またはスキーマの配列のキーワード */
const SCHEMA_KEYWORDS = [
  "items",
  "prefixItems",
  "additionalItems",
  "additionalProperties",
  "allOf",
  "anyOf",
  "oneOf",
];

/** 値が、名前からスキーマへの対応表のキーワード */
const SCHEMA_MAP_KEYWORDS = [
  "properties",
  "patternProperties",
  "definitions",
  "$defs",
];

const isObject = (value: unknown): value is Schema =>
  typeof value === "object" && value !== null;

const isClosedEmptyObject = (schema: Schema) =>
  schema.type === "object" &&
  schema.additionalProperties === false &&
  (schema.properties === undefined ||
    (isObject(schema.properties) &&
      Object.keys(schema.properties).length === 0)) &&
  Object.keys(schema).every((key) => EMPTY_OBJECT_KEYWORDS.has(key));

/** `const` や `default` などの値はスキーマではないので、スキーマを持つキーワードだけをたどる */
const markClosedEmptyObjects = (schema: unknown, visited: Set<unknown>) => {
  // `$ref` は展開済みで、同じオブジェクトの共有や循環がありうる
  if (!isObject(schema) || visited.has(schema)) return;
  visited.add(schema);

  if (isClosedEmptyObject(schema)) {
    schema.tsType = "{}";
    return;
  }
  for (const keyword of SCHEMA_KEYWORDS) {
    for (const child of [schema[keyword]].flat()) {
      markClosedEmptyObjects(child, visited);
    }
  }
  for (const keyword of SCHEMA_MAP_KEYWORDS) {
    const map = schema[keyword];
    if (!isObject(map)) continue;
    for (const child of Object.values(map)) {
      markClosedEmptyObjects(child, visited);
    }
  }
};

/**
 * プロパティを持たず `additionalProperties: false` のオブジェクトを `{}` として出力する。
 *
 * json-schema-to-typescript は v17 からこれを `{ [k: string]: never }` と出力する。
 * バックエンドのスキーマには、実際には文字列を返す日付の項目がこの形で書かれているものがあり、
 * `never` になると利用側で文字列を代入・キャストできなくなる。
 */
export const compileSchema = (schema: Schema, name: string) => {
  const cloned = structuredClone(schema);
  markClosedEmptyObjects(cloned, new Set());
  return compile(cloned, name, { bannerComment: "" });
};
