import { BpmnProcess } from "@roxtra/processhub-sdk/lib/process/bpmn/bpmnprocess.js";
import { BpmnError } from "@roxtra/processhub-sdk/lib/instance/bpmnerror.js";
import { IServiceTaskEnvironment } from "@roxtra/processhub-sdk/lib/servicetask/servicetaskenvironment.js";
import { ProcessExtras } from "@roxtra/processhub-sdk/lib/process/processinterfaces.js";
import { InstanceExtras } from "@roxtra/processhub-sdk/lib/instance/instanceinterfaces.js";
import { WorkspaceExtras } from "@roxtra/processhub-sdk/lib/workspace/workspaceinterfaces.js";
import { DefaultRoles } from "@roxtra/processhub-sdk/lib/process/processrights.js";
import { isPotentialRoleOwner } from "@roxtra/processhub-sdk/lib/process/processrights.js";
import { UserExtras } from "@roxtra/processhub-sdk/lib/user/userinterfaces.js";
import { tl } from "@roxtra/processhub-sdk/lib/tl.js";
import { postJson } from "@roxtra/processhub-sdk/lib/legacyapi/apirequests.js";
import { ProcessRequestRoutes, IGetArchiveViewsRequest, IGetArchiveViewsReply } from "@roxtra/processhub-sdk/lib/process/legacyapi.js";
import { applyViewFilters, IGridOptions } from "./utils/view-filters.js";
import { applyViewSorting } from "./utils/view-sorting.js";
import { generateXLSX, IGenerateXLSXOptions } from "./utils/xlsx-generator.js";
import { getDefaultView } from "./utils/default-view.js";
import { IntegratedModuleName } from "@roxtra/processhub-sdk/lib/modules/imodule.js";
import { LANE_KEY_PREFIX } from "./utils/field-keys.js";

enum ErrorCodes {
  PERMISSION_ERROR = "PERMISSION_ERROR",
  VIEW_NOT_FOUND = "VIEW_NOT_FOUND",
  TIMER_START = "TIMER_START",
  ATTACHMENT_ERROR = "ATTACHMENT_ERROR",
  CONFIG_INVALID = "CONFIG_INVALID",
}

export function isTimerStart(events: { id: string; eventDefinitions?: { $type: string }[] }[], takenStartEvent: string): boolean {
  const start = events.find((event) => event.id === takenStartEvent);
  return start?.eventDefinitions?.some((definition) => definition.$type === "bpmn:TimerEventDefinition") ?? false;
}

export async function serviceLogic(environment: IServiceTaskEnvironment): Promise<void> {
  const processObject: BpmnProcess = new BpmnProcess();
  await processObject.loadXml(environment.bpmnXml);
  const taskObject = processObject.getExistingTask(processObject.processId(), environment.bpmnTaskId);
  const extensionValues = BpmnProcess.getExtensionValues(taskObject);
  const config = extensionValues.serviceTaskConfigObject;

  const language = environment.instanceDetails.startedBy?.user?.language || "de-DE";

  if (config === undefined) {
    throw new BpmnError(ErrorCodes.CONFIG_INVALID, tl("Fehlende oder fehlerhafte Konfiguration.", language));
  }

  const fields = config.fields;
  const processId = fields.find((f) => f.key === "processId")?.value.split("/")[1];
  const publicViewId = fields.find((f) => f.key === "publicViewId")?.value;
  const reportField = fields.find((f) => f.key === "reportField")?.value;
  const fileNameField = fields.find((f) => f.key === "fileNameField")?.value;

  environment.logger.debug(`Configuration - processId: ${processId}, publicViewId: ${publicViewId}, reportField: ${reportField}, fileNameField: ${fileNameField}`);

  if (!processId || !publicViewId) {
    throw new BpmnError(ErrorCodes.CONFIG_INVALID, tl("Die Prozess-ID und öffentliche Ansicht müssen konfiguriert sein.", language));
  }

  // Use the user who started the instance for permission checks, not the current task executor (sender)
  const userId = environment.instanceDetails.startedBy?.memberId;

  // TimerStartEvent check: if the takenStartEvent references a start event with a timer definition, abort
  const takenStartEvent = environment.instanceDetails.takenStartEvent;
  if (takenStartEvent && isTimerStart(processObject.getStartEvents(processObject.processId()), takenStartEvent)) {
    throw new BpmnError(ErrorCodes.TIMER_START, tl("Der Service darf nicht im Systemkontext (TimerStartEvent) ausgeführt werden.", language));
  }

  if (!userId) {
    throw new BpmnError(ErrorCodes.PERMISSION_ERROR, tl("Die Prozessinstanz hat keinen gültigen Startbenutzer.", language));
  }

  const processDetails = await environment.processes.getProcessDetails(processId, ProcessExtras.ExtrasProcessRolesWithMemberNames | ProcessExtras.ExtrasBpmnXml);

  // Permission check
  // ExtrasGroups is required by isPotentialRoleOwner (throws without workspace.extras.groups)
  const workspace = await environment.workspaces.getWorkspaceDetails(processDetails.workspaceId, WorkspaceExtras.ExtrasMembers | WorkspaceExtras.ExtrasGroups);
  const user = await environment.users.getUserDetails(userId, UserExtras.ExtrasWorkspaces);

  const isMember = Array.isArray(user?.extras?.workspaces) && user.extras.workspaces.some((w) => w.workspaceId === workspace?.workspaceId);
  let allowed = false;
  if (workspace && processDetails) {
    if (isMember) {
      // Workspace member must also hold a relevant process role (DashboardViewer, Owner, or Manager)
      allowed =
        isPotentialRoleOwner(userId, DefaultRoles.DashboardViewer, workspace, processDetails, true) ||
        isPotentialRoleOwner(userId, DefaultRoles.Owner, workspace, processDetails, true) ||
        isPotentialRoleOwner(userId, DefaultRoles.Manager, workspace, processDetails, true);
    } else {
      // Non-member: only allow explicit Owner or Manager role assignment
      allowed =
        isPotentialRoleOwner(userId, DefaultRoles.Owner, workspace, processDetails, true) ||
        isPotentialRoleOwner(userId, DefaultRoles.Manager, workspace, processDetails, true);
    }
  }

  if (!allowed) {
    throw new BpmnError(ErrorCodes.PERMISSION_ERROR, tl("Der Benutzer hat keine Berechtigung für den angegebenen Prozess.", language));
  }

  const moduleNames = {
    processes: "processes",
    riskmanagement: "risks",
    actionmanagement: "action",
    "actionmanagement-basic": "action_basic",
    audits: "audit",
  } satisfies Record<string, IntegratedModuleName>;

  const options: IGenerateXLSXOptions = {
    language,
    module: {
      name: "processes",
      urlPrefix: "p",
      title: tl("Prozesse", language),
    },
    instanceCount: processDetails.instanceCount,
    environment,
  };

  // Set module based on process type
  switch (processDetails.urlName) {
    case "riskmanagement":
      options.module = {
        name: moduleNames.riskmanagement,
        urlPrefix: "r",
        title: tl("Risiko", language),
      };
      break;
    case "actionmanagement-basic":
      options.module = {
        name: moduleNames["actionmanagement-basic"],
        urlPrefix: "m",
        title: tl("Maßnahmen", language),
      };
      break;
    case "audits":
      options.module = {
        name: moduleNames.audits,
        urlPrefix: "a",
        title: tl("Audit", language),
      };
      options.auditsSettings = processDetails.auditsSettings;
      break;
    case "actionmanagement":
      options.module = {
        name: moduleNames.actionmanagement,
        urlPrefix: "mp",
        title: tl("Maßnahmen Plus", language),
      };
      break;
  }

  // Fetch archive views and find the configured public view
  // const accessToken = await environment.roxApi.getAccessTokenFromAuth(userId);
  const accessToken = await environment.roxApi.getAccessTokenFromAuth(userId);
  const request: IGetArchiveViewsRequest = { processId };
  const response = (await postJson(ProcessRequestRoutes.GetArchiveViews, request, { accessToken })) as IGetArchiveViewsReply;

  const views = response.views || {};

  // Get view by id and check if it's public
  let viewDetails = Object.hasOwn(views, publicViewId) ? Reflect.get(views, publicViewId) : undefined;
  if (publicViewId !== "default") {
    if (!viewDetails || !viewDetails.publicView) {
      throw new BpmnError(ErrorCodes.VIEW_NOT_FOUND, tl("Die angegebene Ansicht ist nicht öffentlich.", language));
    }
  } else {
    // Default view: If publicViewId is "default"
    viewDetails = await getDefaultView(options.module.name, language, options.module.name === "processes" ? processDetails.extras.bpmnXml : undefined);
  }

  // Get visible columns from the view (only columns that are shown and not hidden)
  const viewColumns = viewDetails.columns.filter((col) => col.show && !col.hidden);
  viewColumns.forEach((col) => {
    if (col.field.startsWith(LANE_KEY_PREFIX)) {
      col.title = processDetails.extras.processRoles?.[col.field.substring(LANE_KEY_PREFIX.length)]?.roleName || col.title;
    }
  });
  const gridOptions = JSON.parse(viewDetails.gridOptions) as IGridOptions;

  // Load all instances with field contents, role owners, and todos
  const instances = await environment.instances.getAllInstancesForProcess(
    processId,
    InstanceExtras.ExtrasFieldContents | InstanceExtras.ExtrasRoleOwners | InstanceExtras.ExtrasTodos,
  );

  instances.sort((a, b) => {
    if (a.createdAt === undefined) return 1;
    if (b.createdAt === undefined) return -1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(); // Show newest instances first by default (can be overridden by view sorting)
  });

  environment.logger.debug(`Found ${instances.length} instances`);

  // Apply filters from gridOptions if available
  let filteredInstances = instances;
  if (gridOptions?.filter) {
    environment.logger.debug(`Applying gridOptions filter in Service Task ${environment.bpmnTaskId}`);
    filteredInstances = applyViewFilters(instances, gridOptions.filter, options);
    environment.logger.debug(`Instances after filtering: ${filteredInstances.length}`);
  }

  // Apply sorting from gridOptions if available
  if (gridOptions?.sort && gridOptions.sort.length > 0) {
    environment.logger.debug(`Applying gridOptions sorting in Service Task ${environment.bpmnTaskId}: ${JSON.stringify(gridOptions.sort)}`);
    filteredInstances = applyViewSorting(filteredInstances, gridOptions, options);
  }

  // Generate XLSX using only the columns defined in the view
  const xlsxBuffer: Buffer = await generateXLSX(filteredInstances, viewColumns, options);

  // Determine file name
  const instance = environment.instanceDetails;
  const contents = instance.extras.fieldContents;
  const val = fileNameField && contents && Object.hasOwn(contents, fileNameField) ? Reflect.get(contents, fileNameField)?.value : undefined;
  let fileName = typeof val === "string" && val.trim() ? val.trim() : `${processId}_report_${Date.now()}.xlsx`;
  if (!fileName.endsWith(".xlsx")) fileName += ".xlsx";
  environment.logger.debug(`Determined file name for report: ${fileName}`);

  // Upload the file and get the URL
  const uploadUrl = await environment.instances.uploadAttachment(instance.instanceId, fileName, xlsxBuffer);
  if (!uploadUrl) {
    throw new BpmnError(ErrorCodes.ATTACHMENT_ERROR, tl("Der Bericht konnte nicht als Datei angehängt werden.", language));
  }

  // Store in configured report field or default
  const targetField = reportField || "autoGeneratedReport";
  if (instance.extras.fieldContents === undefined) instance.extras.fieldContents = {};
  Object.defineProperty(instance.extras.fieldContents, targetField, {
    value: { type: "ProcessHubFileUpload", value: [uploadUrl] },
    writable: true,
    configurable: true,
    enumerable: true,
  });
}

export async function autoexceldeploy(environment: IServiceTaskEnvironment): Promise<boolean> {
  await serviceLogic(environment);
  await environment.instances.updateInstance(environment.instanceDetails);
  return true;
}
