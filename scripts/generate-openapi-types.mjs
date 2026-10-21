import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const rootDir = resolve(new URL("..", import.meta.url).pathname);
const schemaPath = resolve(rootDir, "packages/contracts/openapi.json");
const outputPath = resolve(rootDir, "packages/contracts/src/generated/openapi.ts");
const openapi = JSON.parse(readFileSync(schemaPath, "utf8"));
const schemas = openapi.components?.schemas ?? {};
const methodNames = new Set(["get", "post", "put", "patch", "delete", "options", "head"]);

function sanitizeIdentifier(value) {
  const sanitized = value.replace(/[^a-zA-Z0-9_$]/g, "_");
  return /^[a-zA-Z_$]/.test(sanitized) ? sanitized : `_${sanitized}`;
}

const schemaNames = new Map(
  Object.keys(schemas).map((name) => [name, sanitizeIdentifier(name)]),
);

function refToType(ref) {
  const name = ref.split("/").pop();
  return schemaNames.get(name) ?? sanitizeIdentifier(name);
}

function propertyName(name) {
  return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(name) ? name : JSON.stringify(name);
}

function literal(value) {
  return JSON.stringify(value);
}

function schemaToType(schema) {
  if (!schema || typeof schema !== "object") {
    return "unknown";
  }

  if (schema.$ref) {
    return refToType(schema.$ref);
  }

  if (schema.const !== undefined) {
    return literal(schema.const);
  }

  if (Array.isArray(schema.enum)) {
    const values = schema.enum.map((item) => literal(item)).join(" | ");
    return values || "never";
  }

  if (Array.isArray(schema.oneOf)) {
    return schema.oneOf.map(schemaToType).join(" | ");
  }

  if (Array.isArray(schema.anyOf)) {
    return schema.anyOf.map(schemaToType).join(" | ");
  }

  if (Array.isArray(schema.allOf)) {
    return schema.allOf.map(schemaToType).join(" & ");
  }

  if (Array.isArray(schema.type)) {
    return schema.type.map((type) => schemaToType({ ...schema, type })).join(" | ");
  }

  if (schema.type === "string" && schema.format === "binary") {
    return "Blob | File";
  }

  if (schema.type === "array") {
    return `Array<${schemaToType(schema.items)}>`;
  }

  if (schema.type === "integer" || schema.type === "number") {
    return "number";
  }

  if (schema.type === "boolean") {
    return "boolean";
  }

  if (schema.type === "string") {
    return "string";
  }

  if (schema.type === "null") {
    return "null";
  }

  if (schema.type === "object" || schema.properties) {
    const required = new Set(schema.required ?? []);
    const properties = Object.entries(schema.properties ?? {}).map(([name, child]) => {
      const optional = required.has(name) ? "" : "?";
      return `  ${propertyName(name)}${optional}: ${schemaToType(child)};`;
    });

    if (schema.additionalProperties && schema.additionalProperties !== true) {
      properties.push(`  [key: string]: ${schemaToType(schema.additionalProperties)};`);
    } else if (schema.additionalProperties === true) {
      properties.push("  [key: string]: unknown;");
    }

    return properties.length > 0 ? `{\n${properties.join("\n")}\n}` : "Record<string, never>";
  }

  return "unknown";
}

function responseTypeForStatuses(operation, statuses) {
  for (const status of statuses) {
    const schema =
      operation.responses?.[status]?.content?.["application/json"]?.schema ??
      operation.responses?.[String(status)]?.content?.["application/json"]?.schema;

    if (schema) {
      return schemaToType(schema);
    }
  }

  return "unknown";
}

function responseType(operation, status) {
  return responseTypeForStatuses(operation, [status]);
}

function requestBodyType(operation) {
  const content = operation.requestBody?.content ?? {};
  const schema =
    content["application/json"]?.schema ?? content["multipart/form-data"]?.schema;
  return schema ? schemaToType(schema) : "never";
}

function operationType(operation) {
  return `{
  operationId: ${literal(operation.operationId ?? "")};
  requestBody: ${requestBodyType(operation)};
  responses: {
    ok: ${responseTypeForStatuses(operation, ["200", "201"])};
    accepted: ${responseType(operation, "202")};
    nonAuthoritative: ${responseType(operation, "203")};
    badRequest: ${responseType(operation, "400")};
    forbidden: ${responseType(operation, "403")};
    notFound: ${responseType(operation, "404")};
    tooManyRequests: ${responseType(operation, "429")};
    serviceUnavailable: ${responseType(operation, "503")};
  };
}`;
}

const schemaTypes = Object.entries(schemas).map(([name, schema]) => {
  return `export type ${schemaNames.get(name)} = ${schemaToType(schema)};`;
});

const pathEntries = Object.entries(openapi.paths ?? {});
const pathTypes = pathEntries.map(([path, pathItem]) => {
  const methods = Object.entries(pathItem)
    .filter(([method]) => methodNames.has(method))
    .map(([method, operation]) => `    ${method}: ${operationType(operation)};`);
  return `  ${literal(path)}: {\n${methods.join("\n")}\n  };`;
});

const operationIds = pathEntries.flatMap(([, pathItem]) =>
  Object.entries(pathItem)
    .filter(([method, operation]) => methodNames.has(method) && operation.operationId)
    .map(([, operation]) => operation.operationId),
);

const source = `// Generated by scripts/generate-openapi-types.mjs from packages/contracts/openapi.json.
// Do not edit this file by hand.

${schemaTypes.join("\n\n")}

export interface OpenApiOperations {
${pathTypes.join("\n")}
}

export const openApiPaths = ${JSON.stringify(pathEntries.map(([path]) => path), null, 2)} as const;

export type OpenApiPath = (typeof openApiPaths)[number];

export const openApiOperationIds = ${JSON.stringify(operationIds, null, 2)} as const;

export type OpenApiOperationId = (typeof openApiOperationIds)[number];
`;

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, source, "utf8");
console.log(`Generated ${outputPath}`);
