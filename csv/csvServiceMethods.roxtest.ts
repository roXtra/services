import { expect } from "chai";
import { CSVServiceMethods } from "./csvServiceMethods.js";
import { createEmptyTestServiceEnvironment } from "@roxtra/processhub-sdk/lib/test/testtools.js";

describe("CSV field access", () => {
  it("returns all rows when no filter is supplied", () => {
    const rows = [{ name: "A" }, { name: "B" }];
    expect(CSVServiceMethods.query(rows, "")).to.deep.equal(rows);
    expect(CSVServiceMethods.query(rows, "&  &&")).to.deep.equal(rows);
  });

  it("ignores empty clauses but still checks every requested column and empty value", () => {
    const rows = [{ name: "A", city: "" }, { name: "A", city: "B" }, { name: "C", city: "" }, { name: "A" }];
    expect(CSVServiceMethods.query(rows, "&name=A&&city=&")).to.deep.equal([rows[0]]);
    expect(CSVServiceMethods.query(rows, "missing=value&")).to.deep.equal([]);
  });

  it("matches own columns and preserves missing cells in header order", () => {
    expect(CSVServiceMethods.query([{ name: "test" }], "toString=undefined")).to.deep.equal([]);
    expect(CSVServiceMethods.generateTable([{ a: 1, b: 2 }, { b: 3 }])).to.contain("<tr><th></th><th>3</th></tr>");
  });

  it("handles zero, empty values and literal delimiters without recursive replacement", () => {
    const instance = createEmptyTestServiceEnvironment("").instanceDetails;
    instance.extras.fieldContents = {
      amount: { type: "ProcessHubNumber", value: 0 },
      text: { type: "ProcessHubTextInput", value: "@@amount@@" },
      empty: { type: "ProcessHubTextInput", value: undefined },
    };
    expect(CSVServiceMethods.parseFieldsOfQuery("a=@@amount@@&b=@@text@@&c=@@empty@@", instance)).to.equal("a=0&b=@@amount@@&c=");
    expect(() => CSVServiceMethods.parseFieldsOfQuery("@@toString@@", instance)).to.throw("Missing query field");
    expect(CSVServiceMethods.parseFieldsOfQuery("unfinished@@", instance)).to.equal("unfinished@@");
  });
});
