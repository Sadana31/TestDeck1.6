// Audit: every table gets <table>_audit (testCases -> testCases_audit) and a trigger.
// UPDATE writes one row per CHANGED column (old value, new value). INSERT / DELETE write one row with the row as JSON.
import { batch, query } from './db.js';

// [table, primary key columns, columns not worth auditing, columns never copied into the audit table]
const TABLES = [
  ['reviewStatuses', ['name']], ['runStatuses', ['name']], ['roles', ['name']], ['permissions', ['code']],
  ['rolePermissions', ['role_name', 'permission_code']], ['users', ['userid'], ['last_login','theme'], ['password_hash','theme']], ['settings', ['setting_key']],
  ['applications', ['id']], ['modules', ['id']], ['testCases', ['id'], ['updated_at']], ['testSteps', ['id']],
  ['sprints', ['id']], ['sprintTestCases', ['sprint_id', 'test_case_id']], ['cycles', ['id']], ['results', ['id']],
  ['resultSteps', ['id']], ['attachments', ['id']], ['snapshotLog', ['id']],
  ['projects', ['id']], ['userRoles', ['userid', 'role_name']], ['userProjects', ['userid', 'project_id']], ['userApps', ['userid', 'application_id']], ['testTypes', ['id']], ['testSuites', ['id']], ['testSuiteCases', ['suite_id', 'test_case_id']], ['sprintSuites', ['sprint_id', 'suite_id']],
  ['environments', ['id']], ['operatingSystems', ['id']], ['devices', ['id']],
];

export async function ensureAudit() {
  for (const [t, pk, ignore = [], hide = []] of TABLES) {
    // Password hashes never go into an audit table, so the trigger lists its columns explicitly.
    const cols = (await query('SELECT COLUMN_NAME AS c FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME=@p1 ORDER BY ORDINAL_POSITION', [t])).rows
      .map((r) => r.c).filter((c) => !hide.includes(c)).map((c) => `[${c}]`).join(', ');
    const rid = (a) => pk.map((c) => `ISNULL(JSON_VALUE(${a}.value, '$.${c}'), N'')`).join(` + N'|' + `);
    await batch(`IF OBJECT_ID(N'${t}_audit') IS NULL CREATE TABLE [${t}_audit] (
      audit_id bigint IDENTITY(1,1) PRIMARY KEY, action varchar(10) NOT NULL, row_id nvarchar(200) NULL,
      column_name nvarchar(128) NULL, old_value nvarchar(max) NULL, new_value nvarchar(max) NULL,
      changed_by nvarchar(60) NOT NULL, changed_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME())`);
    const skip = ignore.length ? ` AND nc.[key] NOT IN (${ignore.map((c) => `N'${c}'`).join(',')})` : '';
    await batch(`CREATE OR ALTER TRIGGER [${t}_audit_trg] ON [${t}] AFTER INSERT, UPDATE, DELETE AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @u nvarchar(60) = dbo.fnAppUser();
  DECLARE @hasNew bit = IIF(EXISTS (SELECT 1 FROM inserted), 1, 0), @hasOld bit = IIF(EXISTS (SELECT 1 FROM deleted), 1, 0);
  DECLARE @new nvarchar(max) = (SELECT ${cols} FROM inserted FOR JSON PATH, INCLUDE_NULL_VALUES);
  DECLARE @old nvarchar(max) = (SELECT ${cols} FROM deleted FOR JSON PATH, INCLUDE_NULL_VALUES);
  IF @hasNew = 1 AND @hasOld = 0
    INSERT INTO [${t}_audit] (action, row_id, column_name, old_value, new_value, changed_by)
    SELECT 'INSERT', ${rid('n')}, NULL, NULL, n.value, @u FROM OPENJSON(@new) n;
  ELSE IF @hasNew = 0 AND @hasOld = 1
    INSERT INTO [${t}_audit] (action, row_id, column_name, old_value, new_value, changed_by)
    SELECT 'DELETE', ${rid('o')}, NULL, o.value, NULL, @u FROM OPENJSON(@old) o;
  ELSE IF @hasNew = 1
    INSERT INTO [${t}_audit] (action, row_id, column_name, old_value, new_value, changed_by)
    SELECT 'UPDATE', ${rid('n')}, nc.[key], oc.value, nc.value, @u
    FROM OPENJSON(@new) n
    JOIN OPENJSON(@old) o ON ${rid('o')} = ${rid('n')}
    CROSS APPLY OPENJSON(n.value) nc
    CROSS APPLY OPENJSON(o.value) oc
    WHERE oc.[key] = nc.[key] AND ISNULL(oc.value, NCHAR(1)) <> ISNULL(nc.value, NCHAR(1))${skip};
END`);
  }
}
