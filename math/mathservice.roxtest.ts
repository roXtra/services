import { assert, expect } from "chai";
import MathServiceMethods from "./mathServiceMethods.js";
import {
  addition,
  additionConfig,
  additionServiceLogic,
  subtraktion,
  subtraktionConfig,
  subtraktionServiceLogic,
  multiplikation,
  multiplikationConfig,
  multiplikationServiceLogic,
  division,
  divisionConfig,
  divisionServiceLogic,
} from "./main.js";
import * as fs from "fs";
import { IFieldValue } from "@roxtra/processhub-sdk/lib/data/ifieldvalue.js";
import { IServiceTaskEnvironment } from "@roxtra/processhub-sdk/lib/servicetask/servicetaskenvironment.js";
import { createEmptyTestServiceEnvironment } from "@roxtra/processhub-sdk/lib/test/testtools.js";

const operators = {
  ADDITION: { taskId: "ServiceTask_C479EDB7D2E3D038", calculate: additionServiceLogic },
  SUBTRAKTION: { taskId: "ServiceTask_7E48F9F434FFC8E0", calculate: subtraktionServiceLogic },
  MULTIPLIKATION: { taskId: "ServiceTask_8A0A4BACC8498EBA", calculate: multiplikationServiceLogic },
  DIVISION: { taskId: "ServiceTask_134D60764565E6B9", calculate: divisionServiceLogic },
} as const;

type Operator = (typeof operators)[keyof typeof operators];

describe("services", () => {
  describe("math", () => {
    function operand(value: number | string): IFieldValue {
      return { type: typeof value === "number" ? "ProcessHubNumber" : "ProcessHubTextInput", value };
    }

    function createEnvironment(operator: Operator, left: number | string, right: number | string): IServiceTaskEnvironment {
      const env = createEmptyTestServiceEnvironment(fs.readFileSync("./testfiles/math-service.bpmn", "utf8"));
      env.bpmnTaskId = operator.taskId;
      // eslint-disable-next-line @typescript-eslint/naming-convention, @typescript-eslint/no-deprecated
      env.fieldContents = { Feld_1: operand(left), Feld_2: operand(right) };
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      env.instanceDetails.extras.fieldContents = env.fieldContents;

      return env;
    }

    async function calculate(operator: Operator, left: number | string, right: number | string): Promise<IFieldValue | undefined> {
      const env = createEnvironment(operator, left, right);
      await operator.calculate(env);
      const fields = env.instanceDetails.extras.fieldContents!;
      expect(fields.Feld_1?.value).to.equal(left);
      expect(fields.Feld_2?.value).to.equal(right);
      return fields.Ergebnis;
    }

    async function executeMathTest(num1: number, num2: number, expected: number | undefined, operator: Operator): Promise<void> {
      const result = await calculate(operator, num1, num2);
      if (expected === undefined) assert.isUndefined(result);
      else assert.closeTo(result?.value as number, expected, 0.0001);
    }

    for (const [operator, expected] of [
      [operators.ADDITION, 10],
      [operators.SUBTRAKTION, 6],
      [operators.MULTIPLIKATION, 16],
      [operators.DIVISION, 4],
    ] as const) {
      it(`calculates with numeric text for ${operator.taskId}`, async () => {
        const result = await calculate(operator, "8", "2");
        expect(result?.value).to.equal(expected);
      });
    }

    it("leaves the result unset when the divisor is text zero", async () => {
      const result = await calculate(operators.DIVISION, 8, "0");
      expect(result).to.equal(undefined);
    });

    it("accepts signed decimals and rejects empty, ambiguous and non-finite inputs", () => {
      const env = createEnvironment(operators.ADDITION, 1, 2);
      const fields = env.instanceDetails.extras.fieldContents!;
      fields.input = { type: "ProcessHubTextInput", value: " -2.5 " };
      expect(MathServiceMethods.getNumberFromField(env, "input")).to.equal(-2.5);
      fields.input = { type: "ProcessHubTextInput", value: "+1.5e2" };
      expect(MathServiceMethods.getNumberFromField(env, "input")).to.equal(150);
      for (const value of ["", " ", "2kg", "2,5", "0x10", "1.2.3", "+", "1e", "1e999", "Infinity", NaN, Infinity, null, undefined]) {
        fields.input = { type: "ProcessHubTextInput", value };
        expect(() => MathServiceMethods.getNumberFromField(env, "input")).to.throw("must contain a number");
      }
    });

    // Addition Tests
    it("executes addition_a5185c7e-62f6-4f8c-8913-f28a95da0005", async () => {
      await executeMathTest(1, 2, 3, operators.ADDITION);
    });

    it("executes addition_c3d5248b-17d7-4670-8990-8e5872792d9b", async () => {
      await executeMathTest(2, 1, 3, operators.ADDITION);
    });

    it("executes addition_f247910d-9629-426d-898c-1a2720ec0318", async () => {
      await executeMathTest(1, 0, 1, operators.ADDITION);
    });

    it("executes addition_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(1, -1, 0, operators.ADDITION);
    });

    it("executes addition_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(-2, -1, -3, operators.ADDITION);
    });

    // Subtraktion Tests
    it("executes subtraktion_asd0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(2, 1, 1, operators.SUBTRAKTION);
    });

    it("executes subtraktion_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(1, 2, -1, operators.SUBTRAKTION);
    });

    it("executes subtraktion_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(1, 1, 0, operators.SUBTRAKTION);
    });

    it("executes subtraktion_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(-2, 1, -3, operators.SUBTRAKTION);
    });

    it("executes subtraktion_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(2, -1, 3, operators.SUBTRAKTION);
    });

    it("executes subtraktion_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(-2, -1, -1, operators.SUBTRAKTION);
    });

    it("executes subtraktion_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(-1, -1, 0, operators.SUBTRAKTION);
    });

    // Multiplikation Tests
    it("executes multiplikation_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(1, 1, 1, operators.MULTIPLIKATION);
    });

    it("executes multiplikation_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(1, 2, 2, operators.MULTIPLIKATION);
    });

    it("executes multiplikation_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(3, 2, 6, operators.MULTIPLIKATION);
    });

    it("executes multiplikation_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(2, 3, 6, operators.MULTIPLIKATION);
    });

    it("executes multiplikation_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(-2, -3, 6, operators.MULTIPLIKATION);
    });

    it("executes multiplikation_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(2, -3, -6, operators.MULTIPLIKATION);
    });

    it("executes multiplikation_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(-2, 3, -6, operators.MULTIPLIKATION);
    });

    it("executes multiplikation_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(0, 3, 0, operators.MULTIPLIKATION);
    });

    it("executes multiplikation_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(0, -3, 0, operators.MULTIPLIKATION);
    });

    // Division Tests
    it("executes division_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(2, 1, 2, operators.DIVISION);
    });

    it("executes division_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(1, 2, 0.5, operators.DIVISION);
    });

    it("executes division_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(2, 2, 1, operators.DIVISION);
    });

    it("executes division_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(0, 2, 0, operators.DIVISION);
    });

    it("executes division_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(-2, 1, -2, operators.DIVISION);
    });

    it("executes division_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(2, -1, -2, operators.DIVISION);
    });

    it("executes division_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(-2, -1, 2, operators.DIVISION);
    });

    it("executes division_0e3de84d-416f-4a32-ae16-eecea2953ef2", async () => {
      await executeMathTest(1, 0, undefined, operators.DIVISION);
    });

    describe("bundle test", () => {
      it("should check for bundled methods", () => {
        expect(typeof addition).to.equal("function");
        expect(typeof additionConfig).to.equal("function");

        expect(typeof subtraktion).to.equal("function");
        expect(typeof subtraktionConfig).to.equal("function");

        expect(typeof multiplikation).to.equal("function");
        expect(typeof multiplikationConfig).to.equal("function");

        expect(typeof division).to.equal("function");
        expect(typeof divisionConfig).to.equal("function");
      });
    });
  });
});
