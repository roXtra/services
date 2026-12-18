import { IFieldValue } from "@roxtra/processhub-sdk/lib/data/ifieldvalue.js";
import { IInstanceDetails, InstanceExtras } from "@roxtra/processhub-sdk/lib/instance/instanceinterfaces.js";
import { BpmnProcess } from "@roxtra/processhub-sdk/lib/process/bpmn/bpmnprocess.js";
import { IProcessDetails, ProcessExtras } from "@roxtra/processhub-sdk/lib/process/processinterfaces.js";
import { IServiceTaskEnvironment } from "@roxtra/processhub-sdk/lib/servicetask/servicetaskenvironment.js";
import { tl } from "@roxtra/processhub-sdk/lib/tl.js";
import { BpmnError, ErrorCode } from "@roxtra/processhub-sdk/lib/instance/bpmnerror.js";

function getNumberOfInstancesOfSpecificYear(instances: IInstanceDetails[], year: number): number {
  let count = 0;

  for (const currentInstance of instances) {
    const { createdAt } = currentInstance;
    if (createdAt === undefined) {
      throw new Error(`createdAt is undefined for instance ${currentInstance.instanceId}, cannot proceed with service!`);
    }

    const instanceYear = new Date(createdAt).getFullYear();

    if (year === instanceYear) {
      count++;
    }
  }
  return count;
}

export async function serviceLogic(processDetails: IProcessDetails, environment: IServiceTaskEnvironment, targetField: string): Promise<void> {
  const allInstances = await environment.instances.getAllInstancesForProcess(processDetails.processId, InstanceExtras.None);

  if (allInstances === undefined) {
    throw new Error("instances are undefined, cannot proceed with service!");
  }
  if (environment.instanceDetails.createdAt === undefined) {
    throw new Error("instanceDetails.createdAt is undefined, cannot proceed with service!");
  }
  if (environment.instanceDetails.extras.fieldContents === undefined) {
    throw new Error("fieldContents are undefined, cannot proceed with service!");
  }

  const instanceYear = environment.instanceDetails.createdAt.getFullYear();
  const numberOfInstances = getNumberOfInstancesOfSpecificYear(allInstances, instanceYear);
  const nr: string = numberOfInstances < 10 ? instanceYear.toString() + "/0" + numberOfInstances.toString() : instanceYear.toString() + "/" + numberOfInstances.toString();

  const newValue: IFieldValue = {
    value: nr,
    type: "ProcessHubTextInput",
  };

  if (!targetField.trim()) throw new Error("Missing target field name");
  Object.defineProperty(environment.instanceDetails.extras.fieldContents, targetField, { value: newValue, enumerable: true, writable: true, configurable: true });
}

export async function antragsnrAction(environment: IServiceTaskEnvironment): Promise<boolean> {
  const language = environment.sender.language || "de-DE";
  const processObject: BpmnProcess = new BpmnProcess();
  await processObject.loadXml(environment.bpmnXml);
  const taskObject = processObject.getExistingTask(processObject.processId(), environment.bpmnTaskId);
  const extensionValues = BpmnProcess.getExtensionValues(taskObject);

  const config = extensionValues.serviceTaskConfigObject;

  if (config === undefined) {
    throw new BpmnError(ErrorCode.ConfigInvalid, tl("Der Service ist nicht korrekt konfiguiriert, die Konfiguration konnte nicht geladen werden.", language));
  }

  const fields = config.fields;
  const targetField = fields.find((f) => f.key === "targetfield")?.value;

  if (targetField === undefined) {
    throw new BpmnError(ErrorCode.ConfigInvalid, tl("Der Service ist nicht korrekt konfiguiriert, das Zielfeld wurde nicht ausgefüllt.", language));
  }

  const processDetails = await environment.processes.getProcessDetails(environment.instanceDetails.processId, ProcessExtras.ExtrasInstances);
  await serviceLogic(processDetails, environment, targetField);
  await environment.instances.updateInstance(environment.instanceDetails);
  return true;
}
