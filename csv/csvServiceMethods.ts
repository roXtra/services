import { IInstanceDetails } from "@roxtra/processhub-sdk/lib/instance/instanceinterfaces.js";

export class CSVServiceMethods {
  public static query(objectArray: Record<string, unknown>[], queryString: string): Record<string, unknown>[] {
    const filters = queryString
      .split("&")
      .filter((condition) => condition.trim() !== "")
      .map((condition) => condition.split("=", 2));

    return objectArray.filter((row) => {
      let matches = true;
      for (const [key, value] of filters) {
        if (!Object.hasOwn(row, key) || Reflect.get(row, key) !== value) matches = false;
      }
      return matches;
    });
  }

  public static generateTable(rows: Array<Record<string, unknown>>): string {
    let keys: string[];
    try {
      keys = Object.keys(rows[0]);
    } catch {
      return "";
    }

    let table = "<table><tr>";
    keys.forEach((key) => {
      table += "<th>" + String(key) + "</th>";
    });
    table += "</tr>";
    rows.forEach((row) => {
      table += "<tr>";
      keys.forEach((key) => {
        table += "<th>" + String(Object.hasOwn(row, key) ? Reflect.get(row, key) : "") + "</th>";
      });
      table += "</tr>";
    });
    return (table += "</table>");
  }

  public static parseFieldsOfQuery(query: string, instance: IInstanceDetails): string {
    if (instance.extras.fieldContents === undefined) {
      throw new Error("fieldContents are undefined, cannot proceed!");
    }

    const fields = instance.extras.fieldContents;
    return query.replace(/@@(.*?)@@/g, (placeholder, name: string) => {
      const field = Object.hasOwn(fields, name) ? Reflect.get(fields, name) : undefined;
      if (!field) throw new Error(`Missing query field "${name}"`);
      const value = field.value;
      if (value == null) return "";
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean" || value instanceof Date) return String(value);
      throw new Error(`Query field "${name}" must contain a scalar value`);
    });
  }
}
