import { parseAndInsertStringWithFieldContent } from "@roxtra/processhub-sdk/lib/data/datatools.js";
import { FieldType, FieldValueType } from "@roxtra/processhub-sdk/lib/data/ifieldvalue.js";
import { BpmnError } from "@roxtra/processhub-sdk/lib/instance/bpmnerror.js";
import { BpmnProcess } from "@roxtra/processhub-sdk/lib/process/bpmn/bpmnprocess.js";
import { IServiceTaskEnvironment } from "@roxtra/processhub-sdk/lib/servicetask/servicetaskenvironment.js";
import { getConnectionPool } from "./database.js";

export enum ErrorCodes {
  DB_ERROR = "DB_ERROR",
}

export async function executeQuery(environment: IServiceTaskEnvironment, configPath: string): Promise<boolean> {
  const processObject: BpmnProcess = new BpmnProcess();
  await processObject.loadXml(environment.bpmnXml);
  const taskObject = processObject.getExistingTask(processObject.processId(), environment.bpmnTaskId);
  const extensionValues = BpmnProcess.getExtensionValues(taskObject);
  const serviceTaskConfig = extensionValues.serviceTaskConfigObject;

  if (serviceTaskConfig === undefined) {
    throw new Error("Config is undefined, cannot proceed with service!");
  }

  const fields = serviceTaskConfig.fields;

  let query = fields.find((f) => f.key === "query")?.value;
  const targetField = fields.find((f) => f.key === "targetField")?.value;

  if (query === undefined) {
    throw new Error("query is undefined, cannot proceed with service!");
  }
  if (targetField === undefined) {
    throw new Error("targetField is undefined, cannot proceed with service!");
  }

  if (environment.instanceDetails.extras.roleOwners === undefined) {
    throw new Error("environment.instanceDetails.extras.roleOwners is undefined, cannot proceed with service!");
  }
  if (environment.instanceDetails.extras.fieldContents === undefined) {
    throw new Error("fieldContents are undefined, cannot proceed with service!");
  }

  const pool = await getConnectionPool(fields, environment.logger, configPath);
  // Connect to your database
  try {
    await pool.connect();

    query = parseAndInsertStringWithFieldContent(
      query,
      environment.instanceDetails.extras.fieldContents,
      processObject,
      environment.instanceDetails.extras.roleOwners,
      environment.sender.language || "de-DE",
      await environment.roxApi.getUsersConfig(),
      true,
    );

    if (query === undefined) {
      throw new Error("query is undefined after parseAndInsertStringWithFieldContent, cannot proceed with service!");
    }

    const result = await pool.request().query<{ result: FieldValueType | undefined | null }>(query);

    const rows = result.recordset;

    if (rows.length > 0) {
      const contents = environment.instanceDetails.extras.fieldContents;
      const target = Object.hasOwn(contents, targetField) ? Reflect.get(contents, targetField) : undefined;
      const resultValue = rows[0].result;
      if (target) {
        target.value = resultValue;
      } else {
        const definition = processObject.getFieldDefinitions().find((field) => field.name === targetField);
        const type: FieldType = definition?.type ?? "ProcessHubTextInput";
        Object.defineProperty(contents, targetField, { value: { type, value: resultValue }, enumerable: true, writable: true, configurable: true });
      }
      await environment.instances.updateInstance(environment.instanceDetails);
    }
  } catch (ex) {
    throw new BpmnError(ErrorCodes.DB_ERROR, String(ex));
  } finally {
    await pool.close();
  }
  return true;
}
