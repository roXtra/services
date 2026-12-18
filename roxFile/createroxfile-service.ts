import { ICreateFileRequestBody } from "./roxtrafileapitypes.js";
import { missingRequiredField, initRequiredFields, RoXtraFileApi } from "./roxtrafileapi.js";
import { IRoXtraFileApi } from "./iroxtrafileapi.js";
import { BpmnError, ErrorCode } from "@roxtra/processhub-sdk/lib/instance/bpmnerror.js";
import { requireField } from "./fields.js";
import { IServiceTaskEnvironment, getFields } from "@roxtra/processhub-sdk/lib/servicetask/servicetaskenvironment.js";
import { decodeURLSafeBase64 } from "@roxtra/processhub-sdk/lib/tools/stringtools.js";
import { IInstanceDetails } from "@roxtra/processhub-sdk/lib/instance/instanceinterfaces.js";

let APIUrl: string;
let efAccessToken: string;

function createFileIDField(fileIDFieldName: string, response: { Fields: { Value: string }[] }, instance: IInstanceDetails): void {
  if (fileIDFieldName) {
    if (instance.extras.fieldContents === undefined) {
      throw new Error("instance.extras.fieldContents are undefined, cannot proceed with service!");
    }

    Object.defineProperty(instance.extras.fieldContents, fileIDFieldName, {
      value: {
        value: response.Fields[0].Value,
        type: "ProcessHubTextArea",
      },
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
}

async function readUpload(environment: IServiceTaskEnvironment, url: string) {
  const relativePath = url.split(/[?#]/, 1)[0].split("/files/").at(1);
  const [workspaceId, processId, ...folders] = relativePath?.split("/").map((part) => decodeURIComponent(part)) ?? [];
  const encodedName = folders.pop();
  if (!workspaceId || !processId || !encodedName) {
    throw new BpmnError(ErrorCode.ConfigInvalid, "Incomplete attachment URL.");
  }

  // Older uploads can contain a URI-encoded name inside the Base64 segment.
  const name = decodeURLSafeBase64(encodedName);
  const fileName = /%[0-9a-f]{2}/i.test(name) ? decodeURIComponent(name) : name;
  if ([workspaceId, processId, ...folders, fileName].some((part) => !part || part === "." || part === ".." || /[\\/:]/.test(part) || part.includes("\0"))) {
    throw new BpmnError(ErrorCode.ConfigInvalid, "Invalid attachment path.");
  }

  const buffer = await environment.fileStore.getFileBuffer(workspaceId, processId, [...folders, fileName].join("/"));
  return { fileName, fileData: buffer.toString("base64") };
}

function generateTitleWithDataType(title: string, fileName: string): string {
  if (!title.trim()) return fileName;

  const titlePart = title.trim().split(".")[0];

  const splittedFileName = fileName.trim().split(".");
  splittedFileName[0] = titlePart;

  return splittedFileName.join(".");
}

// Extract the serviceLogic that testing is possible
export async function serviceLogic(environment: IServiceTaskEnvironment, roxtraFileAPI: IRoXtraFileApi): Promise<IInstanceDetails> {
  const fields = await getFields(environment);
  const instance = environment.instanceDetails;

  const requiredFields = initRequiredFields(["docType", "destinationID", "destinationType"], fields);
  const missingField = missingRequiredField(requiredFields);

  if (missingField.isMissing) {
    throw new BpmnError(ErrorCode.ConfigInvalid, `Ein Feld in der Konfiguration wurde nicht gesetzt: ${String(missingField.key)}`);
  }

  // Get field name of the corresponding field ID
  const docType = requiredFields.get("docType")?.value;
  const destinationID = requiredFields.get("destinationID")?.value;
  const destinationType = requiredFields.get("destinationType")?.value;

  const roxFileField = fields.find((f) => f.key === "roxFile")?.value;
  const titleField = fields.find((f) => f.key === "title")?.value;
  const descriptionField = fields.find((f) => f.key === "description")?.value;
  const fileIDFieldName = fields.find((f) => f.key === "fileIDFieldName")?.value;

  if (docType === undefined) {
    throw new Error("docType is undefined, cannot proceed!");
  }
  if (destinationID === undefined) {
    throw new Error("destinationID is undefined, cannot proceed!");
  }
  if (destinationType === undefined) {
    throw new Error("destinationType is undefined, cannot proceed!");
  }
  if (roxFileField === undefined) {
    throw new Error("roxFileField is undefined, cannot proceed!");
  }
  if (titleField === undefined) {
    throw new Error("titleField is undefined, cannot proceed!");
  }
  if (descriptionField === undefined) {
    throw new Error("descriptionField is undefined, cannot proceed!");
  }
  if (fileIDFieldName === undefined) {
    throw new Error("fileIDFieldName is undefined, cannot proceed!");
  }

  // Get the value of a selected field
  const upload = requireField(environment.instanceDetails.extras.fieldContents, roxFileField).value;
  if (!Array.isArray(upload) || typeof upload[0] !== "string" || !upload[0]) {
    throw new BpmnError(ErrorCode.ConfigInvalid, `Missing file in field "${roxFileField}".`);
  }
  const title = requireField(environment.instanceDetails.extras.fieldContents, titleField).value as string;
  const description = requireField(environment.instanceDetails.extras.fieldContents, descriptionField).value as string;

  const { fileName, fileData } = await readUpload(environment, upload[0]);
  const titleWithEnding = generateTitleWithDataType(title, fileName);

  const body: ICreateFileRequestBody = {
    DestinationID: destinationID,
    DestinationType: destinationType,
    DocTypeID: docType,
    Fields: [
      {
        Id: "Description",
        Value: description,
      },
    ],
    FileData: {
      Base64EncodedData: fileData,
      Filename: titleWithEnding,
    },
  };

  // Code for Post Request
  const response = await roxtraFileAPI.createRoxFileCall(APIUrl, body, efAccessToken, environment.roxApi.getApiToken());
  createFileIDField(fileIDFieldName, response, instance);
  return instance;
}

export async function createRoxFile(environment: IServiceTaskEnvironment): Promise<boolean> {
  APIUrl = environment.roxApi.getEfApiEndpoint();
  efAccessToken = await environment.roxApi.getEfApiToken();

  await serviceLogic(environment, new RoXtraFileApi());
  await environment.instances.updateInstance(environment.instanceDetails);

  return true;
}
