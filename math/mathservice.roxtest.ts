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
  ADDITION: "ServiceTask_C479EDB7D2E3D038",
  SUBTRAKTION: "ServiceTask_7E48F9F434FFC8E0",
  MULTIPLIKATION: "ServiceTask_8A0A4BACC8498EBA",
  DIVISION: "ServiceTask_134D60764565E6B9",
} as const;

describe("services", () => {
  describe("math", () => {
    function createEnvironment(bpmnTaskId: string, number1: number, number2: number): IServiceTaskEnvironment {
      const env = createEmptyTestServiceEnvironment(fs.readFileSync("./testfiles/math-service.bpmn", "utf8"));
      env.bpmnTaskId = bpmnTaskId;
      // eslint-disable-next-line @typescript-eslint/naming-convention, @typescript-eslint/no-deprecated
      env.fieldContents = { Feld_1: { type: "ProcessHubNumber", value: number1 }, Feld_2: { type: "ProcessHubNumber", value: number2 } };
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      env.instanceDetails.extras.fieldContents = env.fieldContents;

      return env;
    }

    async function executeMathTest(num1: number, num2: number, expResult: number, operator: (typeof operators)[keyof typeof operators]): Promise<void> {
      const env = createEnvironment(operator, num1, num2);

      switch (operator) {
        case operators.ADDITION:
          await additionServiceLogic(env);
          break;
        case operators.SUBTRAKTION:
          await subtraktionServiceLogic(env);
          break;
        case operators.MULTIPLIKATION:
          await multiplikationServiceLogic(env);
          break;
        case operators.DIVISION:
          await divisionServiceLogic(env);
          break;
      }

      if (operator === operators.DIVISION && num2 === 0) {
        assert.equal((env.instanceDetails.extras.fieldContents?.Feld_1 as IFieldValue).value as number, num1);
        assert.equal((env.instanceDetails.extras.fieldContents?.Feld_2 as IFieldValue).value as number, num2);
        assert.isUndefined(env.instanceDetails.extras.fieldContents?.Ergebnis as IFieldValue);
      } else {
        assert.equal((env.instanceDetails.extras.fieldContents?.Feld_1 as IFieldValue).value as number, num1);
        assert.equal((env.instanceDetails.extras.fieldContents?.Feld_2 as IFieldValue).value as number, num2);
        assert.closeTo((env.instanceDetails.extras.fieldContents?.Ergebnis as IFieldValue).value as number, expResult, 0.0001);
      }
    }

    for (const [operator, calculate, expected] of [
      [operators.ADDITION, additionServiceLogic, 10],
      [operators.SUBTRAKTION, subtraktionServiceLogic, 6],
      [operators.MULTIPLIKATION, multiplikationServiceLogic, 16],
      [operators.DIVISION, divisionServiceLogic, 4],
    ] as const) {
      it(`calculates with numeric text for ${operator}`, async () => {
        const env = createEnvironment(operator, 8, 2);
        const fields = env.instanceDetails.extras.fieldContents!;
        fields.Feld_1 = { type: "ProcessHubTextInput", value: "8" };
        fields.Feld_2 = { type: "ProcessHubTextInput", value: "2" };
        await calculate(env);
        expect(fields.Ergebnis?.value).to.equal(expected);
        expect(fields.Feld_1.value).to.equal("8");
      });
    }

    it("leaves the result unset when the divisor is text zero", async () => {
      const env = createEnvironment(operators.DIVISION, 8, 2);
      const fields = env.instanceDetails.extras.fieldContents!;
      fields.Feld_2 = { type: "ProcessHubTextInput", value: "0" };
      await divisionServiceLogic(env);
      expect(fields.Ergebnis).to.equal(undefined);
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
      await executeMathTest(1, 0, 2, operators.DIVISION);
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
