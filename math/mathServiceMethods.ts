import { IFieldValue } from "@roxtra/processhub-sdk/lib/data/ifieldvalue.js";
import { IServiceTaskEnvironment } from "@roxtra/processhub-sdk/lib/servicetask/servicetaskenvironment.js";

export default class MathServiceMethods {
  static setResult(environment: IServiceTaskEnvironment, name: string, value: IFieldValue): void {
    const fields = environment.instanceDetails.extras.fieldContents;
    if (!fields || !name.trim()) throw new Error("Missing result field");
    Object.defineProperty(fields, name, { value, enumerable: true, writable: true, configurable: true });
  }

  static getNumberFromField(environment: IServiceTaskEnvironment, fieldName: string): number {
    if (environment.instanceDetails.extras.fieldContents === undefined) {
      throw new Error("environment.instanceDetails.extras.fieldContents is undefined, cannot proceed!");
    }

    const fields = environment.instanceDetails.extras.fieldContents;
    const value = Object.hasOwn(fields, fieldName) ? Reflect.get(fields, fieldName)?.value : undefined;
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string") {
      const text = value.trim();
      // Exclude non-decimal literals and empty text. Number validates the full decimal syntax.
      if (/^[\d.eE+-]+$/.test(text)) {
        const number = Number(text);
        if (Number.isFinite(number)) return number;
      }
    }
    throw new Error(`Field "${fieldName}" must contain a number`);
  }
}
