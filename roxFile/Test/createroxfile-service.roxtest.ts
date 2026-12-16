import * as fs from "fs";
import { expect } from "chai";
import { IRoXtraFileApi } from "../iroxtrafileapi.js";
import { ICreateFileRequestBody } from "../roxtrafileapitypes.js";
import { serviceLogicCreateroxfile, createRoxFile, createRoxFileConfig } from "../main.js";
import { IFieldValue } from "@roxtra/processhub-sdk/lib/data/ifieldvalue.js";
import { IServiceTaskEnvironment } from "@roxtra/processhub-sdk/lib/servicetask/servicetaskenvironment.js";
import { createEmptyTestServiceEnvironment } from "@roxtra/processhub-sdk/lib/test/testtools.js";

describe("services", () => {
  describe("roxfile", () => {
    describe("createroxfile-service", () => {
      describe("serviceLogic", () => {
        it("creates a roxFile", async () => {
          const newRoxFileId = "1000";
          const original = fs.readFileSync("./Test/Testfiles/doc.docx");
          const storedName = "Über 100% + Dokument.docx";
          const encodedName = Buffer.from(encodeURIComponent(storedName)).toString("base64url");
          const testApi: IRoXtraFileApi = {
            setFileFieldsCall: async () => {
              // Do nothing
            },
            getFileDetailsCall: () => {
              return Promise.resolve({ Fields: [] });
            },
            // eslint-disable-next-line @typescript-eslint/require-await
            getSelectionsCall: async () => [],
            // eslint-disable-next-line @typescript-eslint/require-await
            createRoxFileCall: async (apiUrl: string, body: ICreateFileRequestBody) => {
              expect(body.DestinationID).to.equal("100");
              expect(body.DestinationType).to.equal("1");
              expect(body.DocTypeID).to.equal("105");
              expect(body.FileData.Filename).to.equal("Das ist ein Titel.docx");
              expect(body.FileData.Base64EncodedData).to.equal(original.toString("base64"));
              return {
                Fields: [{ Value: newRoxFileId }],
              };
            },
          };
          const environment: IServiceTaskEnvironment = createEmptyTestServiceEnvironment(fs.readFileSync("./Test/Testfiles/createroxfile-service.bpmn", "utf8"));
          environment.bpmnTaskName = "createroxfile";
          environment.bpmnTaskId = "ServiceTask_712C1B34834A21B9";

          environment.fileStore.getFileBuffer = (workspaceId, processId, fileName) => {
            expect([workspaceId, processId, fileName]).to.deep.equal(["1", "process", "attachments-instance/version 1/" + storedName]);
            return Promise.resolve(original);
          };

          environment.roxApi.getApiToken = () => "";
          environment.instanceDetails.extras.fieldContents = {
            Anlagen: {
              type: "ProcessHubFileUpload",
              value: [`http://localhost:1080/modules/files/1/process/attachments-instance/version%201/${encodedName}`],
            },
            Titel: {
              type: "ProcessHubTextInput",
              value: "Das ist ein Titel",
            },
            // eslint-disable-next-line @typescript-eslint/naming-convention
            Feld_1: {
              type: "ProcessHubTextInput",
              value: "Beschreibung",
            },
          };

          const instance = await serviceLogicCreateroxfile(environment, testApi);
          expect(instance.extras.fieldContents?.["CreatedRoxFileId"]).not.to.equal(undefined);
          expect((instance.extras.fieldContents?.["CreatedRoxFileId"] as IFieldValue).value).to.equal(newRoxFileId);
        });
      });

      describe("bundle test", () => {
        it("should check for bundled methods", () => {
          expect(typeof createRoxFile).to.equal("function");
          expect(typeof createRoxFileConfig).to.equal("function");
        });
      });
    });
  });
});
