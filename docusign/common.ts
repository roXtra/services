import { BpmnProcess } from "@roxtra/processhub-sdk/lib/process/bpmn/bpmnprocess.js";
import { IServiceTaskEnvironment } from "@roxtra/processhub-sdk/lib/servicetask/servicetaskenvironment.js";
import { tl } from "@roxtra/processhub-sdk/lib/tl.js";
import { BpmnError, ErrorCode } from "@roxtra/processhub-sdk/lib/instance/bpmnerror.js";
import Joi from "joi";
import { readConfigFile as readServiceConfig } from "@roxtra/processhub-sdk/lib/servicetask/configfile.js";

export const stringifyErr = (e: unknown) => JSON.stringify(e, Object.getOwnPropertyNames(e));

export async function loadConfig(environment: IServiceTaskEnvironment, language: string) {
  const bpmnProcess = new BpmnProcess();
  await bpmnProcess.loadXml(environment.bpmnXml);
  const taskObject = bpmnProcess.getExistingTask(bpmnProcess.processId(), environment.bpmnTaskId);
  const extensionValues = BpmnProcess.getExtensionValues(taskObject);
  const config = extensionValues.serviceTaskConfigObject;

  if (config === undefined) {
    throw new BpmnError(ErrorCode.ConfigInvalid, tl("Der Service ist nicht korrekt konfiguriert, die Konfiguration konnte nicht geladen werden.", language));
  }
  return { config, bpmnProcess };
}

interface ISignatureConfig {
  accountId: string;
  userId: string;
  integrationKey: string;
  privateKey: string;
  baseUrl: string;
  oauthBasePath: string;
  callbackUrlBase?: string;
}

const signatureConfigSchema = Joi.object<ISignatureConfig>({
  accountId: Joi.string().required(),
  userId: Joi.string().required(),
  integrationKey: Joi.string().required(),
  privateKey: Joi.string().required(),
  baseUrl: Joi.string().required(),
  oauthBasePath: Joi.string().required(),
  callbackUrlBase: Joi.string().allow(""),
}).unknown(true);

export async function readConfigFile(configPath: string, logger: IServiceTaskEnvironment["logger"]): Promise<ISignatureConfig> {
  const config = await readServiceConfig(configPath, logger, signatureConfigSchema);
  if (!config) throw new BpmnError(ErrorCode.ConfigInvalid, "Service configuration file not found.");
  return config;
}
