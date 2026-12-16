import { expect } from "chai";
import { CSVServiceMethods } from "./csvServiceMethods.js";
import { createEmptyTestServiceEnvironment } from "@roxtra/processhub-sdk/lib/test/testtools.js";

describe("CSV field access", () => {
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
