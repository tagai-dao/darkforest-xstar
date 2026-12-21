import { describe, expect, it } from "vitest";

import postDeploySource from "../../../../contracts/script/PostDeploy.s.sol?raw";
import poolFactorySource from "../../../../contracts/src/nutbox/dapps/dfxstar-score-staking/DFXStarScoreStakingFactory.sol?raw";
import adminSetterSource from "../../../../contracts/src/systems/TestOnlySystem.sol?raw";
import configSetterSource from "../../../../contracts/src/lib/DFXStarConfigLib.sol?raw";

function withoutComments(source: string): string {
  return source.replace(
    /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    "",
  );
}

function implementation(source: string, name: string): string {
  const declaration = new RegExp(`\\bfunction\\s+${name}\\s*\\(`).exec(source);
  if (!declaration) throw new Error(`Function ${name} was not found`);

  const start = source.indexOf("{", declaration.index);
  let depth = 1;
  for (let offset = start + 1; offset < source.length; offset++) {
    if (source[offset] === "{") depth++;
    if (source[offset] === "}" && --depth === 0) {
      return source.slice(declaration.index, offset);
    }
  }
  throw new Error(`Function ${name} has no complete body`);
}

function beforeConfigWrite(source: string): string {
  const write = source.search(/\bDFXStarConfig\.set\s*\(/);
  return write < 0 ? source : source.slice(0, write);
}

function guardsBinding(
  source: string,
  actual: string,
  expected: string,
): boolean {
  if (/\bDFXStarConfigLib\.set\s*\(/.test(source)) {
    source += beforeConfigWrite(implementation(withoutComments(configSetterSource), "set"));
  }
  const requirement = [...source.matchAll(/\brequire\s*\(([^;{}]+);/g)];
  const rejection = [
    ...source.matchAll(/\bif\s*\(([^;{}]+?)\)\s*\{?\s*revert\b/g),
  ];
  const matches = (condition: string, operator: string) =>
    new RegExp(
      `(?:${actual})\\s*${operator}\\s*(?:${expected})|(?:${expected})\\s*${operator}\\s*(?:${actual})`,
    ).test(condition);

  return (
    requirement.some(([, condition]) => matches(condition, "==")) ||
    rejection.some(([, condition]) => matches(condition, "!="))
  );
}

const postDeploy = beforeConfigWrite(
  implementation(withoutComments(postDeploySource), "_setDFXStarConfig"),
);
const adminSetter = beforeConfigWrite(
  implementation(
    withoutComments(adminSetterSource),
    "setDFXStarConfig",
  ),
);
const poolFactory = implementation(
  withoutComments(poolFactorySource),
  "createPool",
);
const sharedWorldSetter = /\.df__setDFXStarConfig\s*\(/.test(postDeploy);
const poolGetter = (getter: string) => `\\.(?:${getter})\\s*\\(\\s*\\)`;

const bindings = [
  {
    name: "World",
    actual: poolGetter("world"),
    expected: "worldAddress\\b|_world\\s*\\(\\s*\\)",
  },
  {
    name: "Community",
    actual: poolGetter("getCommunity|community"),
    expected: "community\\b",
  },
  {
    name: "payment token",
    actual: poolGetter("getCommunityToken|communityToken"),
    expected: "paymentToken\\b",
  },
  {
    name: "factory",
    actual: poolGetter("getFactory|factory"),
    expected: "stakingFactory\\b",
  },
];

// These are source-policy checks. They inspect the two config write paths and
// the factory trust boundary without using an RPC or constructing hostile input.
describe("Nutbox deployment policy", () => {
  it("rejects or clears a configured pool address that has no contract code", () => {
    const noCodeBranch = postDeploy.match(
      /if\s*\(\s*scoreStakingPool\.code\.length\s*==\s*0\s*\)\s*\{([^{}]*)\}/,
    )?.[1];
    const rejectsMissingCode =
      /require\s*\(\s*scoreStakingPool\.code\.length\s*>\s*0\b/.test(
        postDeploy,
      ) ||
      /\b(?:revert|return)\b|scoreStakingPool\s*=\s*address\(0\)/.test(
        noCodeBranch ?? "",
      );

    expect(
      sharedWorldSetter || rejectsMissingCode,
      "A missing deployed pool must stop provisioning or be explicitly cleared before writing config.",
    ).toBe(true);
  });

  it.each(bindings)(
    "validates the $name of the deployed integration before writing config",
    ({ name, actual, expected }) => {
      expect(
        sharedWorldSetter || guardsBinding(postDeploy, actual, expected),
        `PostDeploy must check the expected ${name} or use the validated World setter.`,
      ).toBe(true);
    },
  );

  it.each(bindings)(
    "validates the $name when the World config is changed",
    ({ name, actual, expected }) => {
      expect(
        guardsBinding(adminSetter, actual, expected),
        `The config setter must verify the expected ${name} before making it active.`,
      ).toBe(true);
    },
  );

  it("requires World authorization before reserving its factory binding", () => {
    const bindingWrite = poolFactory.search(
      /poolOfWorld\s*\[\s*world\s*\]\s*=/,
    );
    expect(
      bindingWrite,
      "The test must locate the World binding write.",
    ).toBeGreaterThan(0);
    const beforeBindingWrite = poolFactory.slice(0, bindingWrite);
    const authorizedWorldCommunity =
      /\b(?:authorized|approved|permitted|trusted|expected)Communit(?:y|ies)\s*\[\s*world\s*\]\s*(?:==|!=)\s*community\b/i.test(
        beforeBindingWrite,
      );
    const authorizesWorldCommunity =
      /\b_?(?:authorize|check|require|validate|verify|consume)[\w]*(?:World|Binding|Consent|Approval)[\w]*\s*\(\s*(?:world\s*,\s*community|community\s*,\s*world)\b/i.test(
        beforeBindingWrite,
      );

    expect(
      authorizedWorldCommunity || authorizesWorldCommunity,
      "A recognized Community can reserve a World only with that World's authorization.",
    ).toBe(true);
  });
});
