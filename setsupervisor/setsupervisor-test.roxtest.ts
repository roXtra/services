import assert from "node:assert/strict";
import { createEmptyTestServiceEnvironment } from "@roxtra/processhub-sdk/lib/test/testtools.js";
import { emptyUser } from "@roxtra/processhub-sdk/lib/user/userinterfaces.js";
import { IWorkspaceDetails } from "@roxtra/processhub-sdk/lib/workspace/workspaceinterfaces.js";
import { IRoleOwnerMap } from "@roxtra/processhub-sdk/lib/process/processrights.js";
import { serviceLogic } from "./setsupervisor-service.js";
import { expect } from "chai";
import { setsupervisor, setsupervisorConfig } from "./main.js";

describe("services", () => {
  describe("bundle test", () => {
    it("should check for bundled methods", () => {
      expect(typeof setsupervisor, "setsupervisor").to.equal("function");
      expect(typeof setsupervisorConfig, "setsupervisorConfig").to.equal("function");
    });
  });
});

const xml = `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:ph="http://processhub.com/schema/1.0/bpmn" targetNamespace="test">
  <process id="Process">
    <laneSet id="Roles">
      <lane id="Employee" name="Team"/>
      <lane id="Supervisor" name="Lead"/>
    </laneSet>
    <serviceTask id="Assign">
      <extensionElements>
        <ph:inputOutput>
          <ph:inputParameter name="service-task-config-object">{"selectedServiceId":"set","selectedActionId":"assign","fields":[{"key":"userRoleId","value":"Team","type":"select"},{"key":"supervisorRoleId","value":"Lead","type":"select"}]}</ph:inputParameter>
        </ph:inputOutput>
      </extensionElements>
    </serviceTask>
  </process>
</definitions>`;

function createEnvironment(owners: IRoleOwnerMap | undefined, allowed = true) {
  const env = createEmptyTestServiceEnvironment(xml);
  const workspace: IWorkspaceDetails = { workspaceId: "workspace", displayName: "Team", type: "backend", extras: { groups: [] } };
  env.bpmnTaskId = "Assign";
  env.instanceDetails.extras.roleOwners = owners;
  env.processes.getProcessDetails = () =>
    Promise.resolve({
      processId: "Process",
      workspaceId: workspace.workspaceId,
      displayName: "Assignment",
      description: "",
      type: "backend",
      extras: { processRoles: { Supervisor: { potentialRoleOwners: allowed ? [{ memberId: "lead" }] : [] } } },
    });
  env.roxApi.getSupervisor = (id) => {
    assert.equal(id, "first");
    return Promise.resolve({ type: "user", value: "lead" });
  };
  env.users.getUserDetails = () => Promise.resolve({ ...emptyUser, userId: "lead", extras: { workspaces: [workspace] } });
  env.workspaces.getWorkspaceDetails = () => Promise.resolve(workspace);
  return env;
}

describe("Supervisor assignment", () => {
  it("uses the first employee and replaces only the supervisor in the existing map", async () => {
    const owners = { Employee: [{ memberId: "first" }, { memberId: "second" }], Supervisor: [{ memberId: "previous" }] };
    const env = createEnvironment(owners);
    const result = await serviceLogic(env);
    assert.equal(result.extras.roleOwners, owners);
    assert.deepEqual(owners.Supervisor, [{ memberId: "lead" }]);
    assert.deepEqual(owners.Employee, [{ memberId: "first" }, { memberId: "second" }]);
  });

  it("leaves the previous assignment intact when the supervisor is ineligible", async () => {
    const owners = { Employee: [{ memberId: "first" }], Supervisor: [{ memberId: "previous" }] };
    await assert.rejects(serviceLogic(createEnvironment(owners, false)), { errorCode: "SUPERVISOR_ERROR" });
    assert.deepEqual(owners.Supervisor, [{ memberId: "previous" }]);
  });

  it("rejects a missing role map", async () => {
    await assert.rejects(serviceLogic(createEnvironment(undefined)), { errorCode: "API_ERROR" });
  });

  it("rejects a missing employee role", async () => {
    await assert.rejects(serviceLogic(createEnvironment({})), { errorCode: "API_ERROR" });
  });

  it("rejects a role without employees", async () => {
    await assert.rejects(serviceLogic(createEnvironment({ Employee: [] })), { errorCode: "API_ERROR" });
  });

  it("ignores an employee assignment inherited from the prototype", async () => {
    const inherited = Object.create({ Employee: [{ memberId: "first" }] }) as IRoleOwnerMap;
    await assert.rejects(serviceLogic(createEnvironment(inherited)), { errorCode: "API_ERROR" });
  });
});
