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

const isEmptyRecord = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  Object.keys(value).length === 0;

const isClosedEmptyObject = (schema: Schema) =>
  schema.type === "object" &&
  schema.additionalProperties === false &&
  (schema.properties === undefined || isEmptyRecord(schema.properties)) &&
  Object.keys(schema).every((key) => EMPTY_OBJECT_KEYWORDS.has(key));

/**
 * プロパティを持たず `additionalProperties: false` のオブジェクトを `{}` として出力させる。
 *
 * json-schema-to-typescript は v17 からこれを `{ [k: string]: never }` と出力する。
 * バックエンドのスキーマには、実際には文字列を返す日付の項目がこの形で書かれているものがあり、
 * `never` になると利用側で文字列を代入・キャストできなくなる。
 */
const keepClosedEmptyObjects = (
  value: unknown,
  converted = new Map<object, unknown>(),
): unknown => {
  if (typeof value !== "object" || value === null) return value;

  // `$ref` は展開済みで、同じオブジェクトの共有や循環がありうる
  const known = converted.get(value);
  if (known !== undefined) return known;

  if (Array.isArray(value)) {
    const array: unknown[] = [];
    converted.set(value, array);
    for (const item of value) {
      array.push(keepClosedEmptyObjects(item, converted));
    }
    return array;
  }

  const schema: Schema = {};
  converted.set(value, schema);
  for (const [key, child] of Object.entries(value)) {
    schema[key] = keepClosedEmptyObjects(child, converted);
  }
  if (isClosedEmptyObject(schema)) {
    schema.tsType = "{}";
  }
  return schema;
};

export const compileSchema = (schema: Schema, name: string) =>
  compile(keepClosedEmptyObjects(schema) as Schema, name, {
    bannerComment: "",
  });
