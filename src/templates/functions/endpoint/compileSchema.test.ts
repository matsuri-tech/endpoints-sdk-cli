import { expect, test } from "vitest";
import { compileSchema } from "./compileSchema";

const closedEmptyObject = {
  type: "object",
  properties: {},
  additionalProperties: false,
};

test("プロパティの無い閉じたオブジェクトは {} として出力される", async () => {
  const schema = {
    type: "object",
    properties: {
      startDate: closedEmptyObject,
      dates: { type: "array", items: closedEmptyObject },
    },
    required: ["startDate"],
    additionalProperties: false,
  };

  expect(await compileSchema(schema, "Request"))
    .toBe(`export interface Request {
  startDate: {};
  dates?: {}[];
}
`);
  // 渡されたスキーマは書き換えない
  expect(closedEmptyObject).not.toHaveProperty("tsType");
});

test("プロパティ以外の制約があるオブジェクトは変換しない", async () => {
  const schema = {
    type: "object",
    properties: {
      labels: {
        type: "object",
        patternProperties: { "^x-": { type: "number" } },
        additionalProperties: false,
      },
      anything: { type: "object" },
    },
    additionalProperties: false,
  };

  const result = await compileSchema(schema, "Request");

  expect(result).toContain("[k: string]: number;");
  expect(result).toContain("[k: string]: unknown;");
  expect(result).not.toContain("{}");
});

test("循環するスキーマでも生成できる", async () => {
  const node: Record<string, unknown> = {
    type: "object",
    title: "Node",
    additionalProperties: false,
  };
  node.properties = { child: node, date: closedEmptyObject };

  expect(await compileSchema(node, "Node")).toBe(`export interface Node {
  child?: Node;
  date?: {};
}
`);
});

test("スキーマではない値は変換しない", async () => {
  const schema = {
    type: "object",
    properties: { setting: { type: "object", default: closedEmptyObject } },
    additionalProperties: false,
  };

  expect(await compileSchema(schema, "Request")).not.toContain("tsType");
});

test("__proto__ という名前のプロパティを落とさない", async () => {
  const schema = JSON.parse(
    `{"type":"object","properties":{"__proto__":{"type":"string"}},"additionalProperties":false}`,
  ) as Record<string, unknown>;

  expect(await compileSchema(schema, "Request")).toContain(
    "__proto__?: string;",
  );
});
