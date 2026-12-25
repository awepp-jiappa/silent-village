/**
 * GenRank API v2.13.1 문서 기준 응답 스키마 검사기.
 * 문서와 실제 응답 형식이 다르면 값·원문은 버리고 항목 이름과 자료형만 기록한다.
 */

/** @param {unknown} value */
export function getValueType(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (value === undefined) return "undefined";
  return typeof value;
}

/**
 * 문서 기준 엔드포인트별 기대 필드(점 표기, 배열 원소는 `[]` 사용).
 * 값은 허용되는 자료형 배열이다.
 */
export const DOCUMENTED_SCHEMAS = {
  runs: {
    runs: ["array"],
    "runs[].week_start": ["string"],
    "runs[].status": ["string"],
    "runs[].completed_at": ["string", "null"],
    "runs[].questions_total": ["number", "null"],
    "runs[].questions_completed": ["number", "null"],
  },
  models: {
    models: ["array"],
    "models[].model_id": ["string"],
    "models[].name": ["string"],
    "models[].provider": ["string", "null"],
    "models[].weight": ["number", "null"],
    "models[].effective_from": ["string", "null"],
    "models[].web_search": ["boolean", "null"],
    "models[].collection": ["string", "null"],
    retired: ["array"],
  },
  methodology: {
    current: ["object"],
    "current.version": ["string", "number"],
    "current.effective_from": ["string", "null"],
    next: ["object", "null"],
    changelog: ["array"],
    publish_gate: ["object", "null"],
    url: ["string", "null"],
  },
  regions: {
    regions: ["array"],
    "regions[].id": ["string", "number"],
    "regions[].slug": ["string"],
    "regions[].level": ["string"],
    "regions[].parent_id": ["string", "number", "null"],
    "regions[].name_ko": ["string"],
    "regions[].name_en": ["string", "null"],
    "regions[].name_ja": ["string", "null"],
    "regions[].aliases": ["array"],
    "regions[].leaves": ["array"],
    "regions[].leaves[].key": ["string"],
    "regions[].leaves[].published": ["boolean"],
    "regions[].leaves[].weeks_measured": ["number", "null"],
  },
  categories: {
    categories: ["array"],
    "categories[].key": ["string"],
    "categories[].name_ko": ["string"],
    "categories[].geo_mode": ["string", "null"],
    "categories[].parent_key": ["string", "null"],
    "categories[].questions": ["number"],
    "categories[].regional_questions": ["number", "null"],
    "categories[].brands": ["number", "null"],
    "categories[].match": ["string", "number", "object", "null"],
  },
  category_questions: {
    questions: ["array"],
    "questions[].id": ["string", "number"],
    "questions[].slug": ["string"],
    "questions[].text": ["string"],
    "questions[].intent": ["string", "null"],
    "questions[].topic": ["string", "null"],
    "questions[].region_id": ["string", "number", "null"],
    "questions[].status": ["string"],
    "questions[].first_measured_week": ["string", "null"],
    "questions[].weeks_measured": ["number", "null"],
    "questions[].gate": ["object", "null"],
    total: ["number"],
  },
  questions_results_bulk: {
    results: ["array"],
    "results[].question": ["object", "string"],
    "results[].week_start": ["string"],
    "results[].methodology_version": ["string", "number", "null"],
    "results[].models": ["array"],
    "results[].responses": ["array"],
    "results[].responses[].model_id": ["string"],
    "results[].responses[].measured_at": ["string", "null"],
    "results[].responses[].week_start": ["string", "null"],
    "results[].responses[].response_text": ["string", "null"],
    "results[].responses[].entities": ["array"],
    "results[].responses[].citations": ["array"],
    "results[].responses[].status": ["string"],
    "results[].cells_4w": ["array", "object", "null"],
    "results[].entities": ["array"],
    missing: ["array"],
    unchanged: ["array"],
  },
  question_results_single: {
    question: ["object", "string"],
    week_start: ["string"],
    methodology_version: ["string", "number", "null"],
    models: ["array"],
    responses: ["array"],
    "responses[].model_id": ["string"],
    "responses[].measured_at": ["string", "null"],
    "responses[].week_start": ["string", "null"],
    "responses[].response_text": ["string", "null"],
    "responses[].entities": ["array"],
    "responses[].citations": ["array"],
    "responses[].status": ["string"],
    cells_4w: ["array", "object", "null"],
    entities: ["array"],
  },
};

const MAX_ARRAY_SAMPLES = 5;

/**
 * 실제 페이로드를 문서 스키마와 비교해 불일치(항목 이름 + 자료형만)를 추출한다.
 * @param {string} endpointKey
 * @param {unknown} payload
 */
export function inspectSchemaMismatch(endpointKey, payload) {
  const schema = DOCUMENTED_SCHEMAS[endpointKey];
  if (!schema) {
    return { endpoint: endpointKey, missingFields: [], unexpectedFields: [], hasMismatch: false };
  }

  /** @type {Map<string, { field: string, expectedTypes: string[], actualType: string }>} */
  const missing = new Map();
  /** @type {Map<string, { field: string, actualType: string }>} */
  const unexpected = new Map();

  const rootType = getValueType(payload);
  if (rootType !== "object") {
    missing.set("$root", { field: "$root", expectedTypes: ["object"], actualType: rootType });
    return {
      endpoint: endpointKey,
      missingFields: Array.from(missing.values()),
      unexpectedFields: [],
      hasMismatch: true,
    };
  }

  const schemaKeys = new Set(Object.keys(schema));

  /**
   * 기대 필드가 존재하는지 재귀 확인한다.
   * @param {unknown} node
   * @param {string[]} segments
   * @param {string} fullPath
   */
  function checkExpected(node, segments, fullPath) {
    const [head, ...rest] = segments;
    const isArrayHead = head.endsWith("[]");
    const key = isArrayHead ? head.slice(0, -2) : head;

    if (node === null || typeof node !== "object" || Array.isArray(node)) {
      if (!missing.has(fullPath)) {
        missing.set(fullPath, {
          field: fullPath,
          expectedTypes: schema[fullPath],
          actualType: getValueType(node),
        });
      }
      return;
    }

    const record = /** @type {Record<string, unknown>} */ (node);
    const value = record[key];
    const actualType = getValueType(value);

    if (rest.length === 0) {
      if (!isArrayHead) {
        if (!schema[fullPath].includes(actualType)) {
          if (!missing.has(fullPath)) {
            missing.set(fullPath, {
              field: fullPath,
              expectedTypes: schema[fullPath],
              actualType,
            });
          }
        }
        return;
      }
      if (actualType !== "array") {
        if (!missing.has(fullPath)) {
          missing.set(fullPath, {
            field: fullPath,
            expectedTypes: ["array"],
            actualType,
          });
        }
      }
      return;
    }

    if (isArrayHead) {
      if (actualType !== "array") {
        // 상위 배열 자체가 없거나 다른 자료형이면 상위 필드는 별도로 기록됨
        return;
      }
      const arr = /** @type {unknown[]} */ (value);
      for (const item of arr.slice(0, MAX_ARRAY_SAMPLES)) {
        checkExpected(item, rest, fullPath);
      }
      return;
    }

    if (actualType !== "object") {
      return;
    }
    checkExpected(value, rest, fullPath);
  }

  for (const fieldPath of schemaKeys) {
    checkExpected(payload, fieldPath.split("."), fieldPath);
  }

  /**
   * 문서에 없는 예상 외 항목 이름과 자료형을 수집한다(최대 깊이 2).
   * 값 자체는 절대 기록하지 않는다.
   * @param {Record<string, unknown>} obj
   * @param {string} prefix
   * @param {number} depth
   */
  function collectUnexpected(obj, prefix, depth) {
    if (depth > 2) return;
    for (const key of Object.keys(obj)) {
      const value = obj[key];
      const fieldPath = prefix ? `${prefix}.${key}` : key;
      const actualType = getValueType(value);
      const isDocumented = schemaKeys.has(fieldPath);
      const hasDocumentedChild = Array.from(schemaKeys).some(
        (k) => k.startsWith(`${fieldPath}.`) || k.startsWith(`${fieldPath}[].`),
      );

      if (!isDocumented && !hasDocumentedChild) {
        if (!unexpected.has(fieldPath)) {
          unexpected.set(fieldPath, { field: fieldPath, actualType });
        }
        continue;
      }

      // 문서에 하위 구조가 상세히 정의되지 않은 object/array 필드는 내부 키를 예상 외로 오인하지 않는다.
      if (isDocumented && !hasDocumentedChild) {
        continue;
      }

      if (actualType === "array" && Array.isArray(value)) {
        for (const item of value.slice(0, MAX_ARRAY_SAMPLES)) {
          if (item !== null && typeof item === "object" && !Array.isArray(item)) {
            collectUnexpected(
              /** @type {Record<string, unknown>} */ (item),
              `${fieldPath}[]`,
              depth + 1,
            );
          }
        }
      } else if (actualType === "object" && value !== null && !Array.isArray(value)) {
        collectUnexpected(
          /** @type {Record<string, unknown>} */ (value),
          fieldPath,
          depth + 1,
        );
      }
    }
  }

  collectUnexpected(/** @type {Record<string, unknown>} */ (payload), "", 0);

  const missingFields = Array.from(missing.values()).sort((a, b) =>
    a.field.localeCompare(b.field),
  );
  const unexpectedFields = Array.from(unexpected.values()).sort((a, b) =>
    a.field.localeCompare(b.field),
  );

  return {
    endpoint: endpointKey,
    missingFields,
    unexpectedFields,
    hasMismatch: missingFields.length > 0 || unexpectedFields.length > 0,
  };
}

/**
 * 동일 엔드포인트의 스키마 불일치 결과를 누적 병합한다.
 * @param {Array<{ endpoint: string, missingFields: Array<{ field: string, expectedTypes: string[], actualType: string }>, unexpectedFields: Array<{ field: string, actualType: string }> }>} existingList
 * @param {{ endpoint: string, missingFields: Array<{ field: string, expectedTypes: string[], actualType: string }>, unexpectedFields: Array<{ field: string, actualType: string }>, hasMismatch: boolean }} nextReport
 */
export function mergeSchemaMismatch(existingList, nextReport) {
  if (!nextReport.hasMismatch) return existingList;
  const idx = existingList.findIndex((item) => item.endpoint === nextReport.endpoint);
  if (idx === -1) {
    return [
      ...existingList,
      {
        endpoint: nextReport.endpoint,
        missingFields: [...nextReport.missingFields],
        unexpectedFields: [...nextReport.unexpectedFields],
      },
    ];
  }

  const current = existingList[idx];
  const missingMap = new Map(current.missingFields.map((m) => [`${m.field}:${m.actualType}`, m]));
  for (const m of nextReport.missingFields) {
    missingMap.set(`${m.field}:${m.actualType}`, m);
  }
  const unexpectedMap = new Map(
    current.unexpectedFields.map((u) => [`${u.field}:${u.actualType}`, u]),
  );
  for (const u of nextReport.unexpectedFields) {
    unexpectedMap.set(`${u.field}:${u.actualType}`, u);
  }

  const updated = [...existingList];
  updated[idx] = {
    endpoint: current.endpoint,
    missingFields: Array.from(missingMap.values()).sort((a, b) => a.field.localeCompare(b.field)),
    unexpectedFields: Array.from(unexpectedMap.values()).sort((a, b) =>
      a.field.localeCompare(b.field),
    ),
  };
  return updated;
}
