-- TestDeck v1.3 schema for Microsoft SQL Server. Applied automatically by the server on start.
-- Batches are separated by GO lines. Table names are camelCase; audit tables are <table>_audit
-- (created by the server, see server/src/audit.js).

CREATE FUNCTION dbo.fnAppUser() RETURNS nvarchar(60) AS
BEGIN
  RETURN CONVERT(nvarchar(60), ISNULL(SESSION_CONTEXT(N'appUser'), N'system'));
END
GO

CREATE TABLE reviewStatuses (name nvarchar(40) NOT NULL PRIMARY KEY, sort int NOT NULL, color char(7) NOT NULL);
INSERT INTO reviewStatuses VALUES (N'Draft',1,'#6b7785'),(N'In Review',2,'#b7791f'),(N'Reviewed',3,'#3f7d58'),(N'Obsolete',4,'#8a8f98');
CREATE TABLE runStatuses (name nvarchar(40) NOT NULL PRIMARY KEY, sort int NOT NULL, color char(7) NOT NULL);
INSERT INTO runStatuses VALUES (N'Not Run',1,'#6b7785'),(N'Running',2,'#3b6ea5'),(N'Pass',3,'#3f7d58'),(N'Fail',4,'#b94a48'),(N'Blocked',5,'#b7791f');

CREATE TABLE permissions (code varchar(30) NOT NULL PRIMARY KEY, label nvarchar(100) NOT NULL);
INSERT INTO permissions VALUES
  ('tc.write',N'Add and edit test cases'), ('tc.delete',N'Delete test cases'),
  ('struct.write',N'Add and rename applications and modules'), ('struct.delete',N'Delete applications and modules'),
  ('sprint.write',N'Create sprints and cycles'), ('sprint.delete',N'Delete sprints'),
  ('execute',N'Execute test cases in cycles'), ('settings',N'Use the Settings screens');

CREATE TABLE roles (
  name nvarchar(40) NOT NULL PRIMARY KEY,
  label nvarchar(60) NOT NULL,
  landing_page varchar(20) NOT NULL CHECK (landing_page IN ('dashboard','test-cases','execution','monitoring')),
  is_system bit NOT NULL DEFAULT 0
);
INSERT INTO roles VALUES
  (N'admin',N'Admin','dashboard',1), (N'creator',N'Create','test-cases',1), (N'manager',N'Manager','dashboard',1),
  (N'sprinter',N'Sprints','execution',0), (N'executor',N'Execute','execution',1), (N'readonly',N'Read only','execution',1);

CREATE TABLE rolePermissions (
  role_name nvarchar(40) NOT NULL REFERENCES roles(name) ON DELETE CASCADE,
  permission_code varchar(30) NOT NULL REFERENCES permissions(code),
  PRIMARY KEY (role_name, permission_code)
);
INSERT INTO rolePermissions (role_name, permission_code) SELECT N'admin', code FROM permissions;
INSERT INTO rolePermissions VALUES
  (N'creator','tc.write'),(N'creator','tc.delete'),(N'creator','struct.write'),(N'creator','sprint.write'),
  (N'manager','sprint.write'),(N'sprinter','sprint.write'),(N'executor','execute');

CREATE TABLE users (
  userid nvarchar(40) NOT NULL PRIMARY KEY,
  role_name nvarchar(40) NOT NULL REFERENCES roles(name),
  active bit NOT NULL DEFAULT 1,
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  last_login datetime2 NULL
);

CREATE TABLE settings (setting_key varchar(40) NOT NULL PRIMARY KEY, setting_value nvarchar(200) NOT NULL);
INSERT INTO settings VALUES ('company_name',N'TestDeck'),('tc_prefix',N'TC-'),('tc_digits',N'4'),('snapshot_time',N'23:55');
GO

-- Test case code = prefix + number padded to tc_digits. Changing the settings renames every code.
CREATE FUNCTION dbo.fnTcCode(@id int) RETURNS nvarchar(80) AS
BEGIN
  DECLARE @prefix nvarchar(40) = (SELECT setting_value FROM settings WHERE setting_key = 'tc_prefix');
  DECLARE @digits int = ISNULL(TRY_CAST((SELECT setting_value FROM settings WHERE setting_key = 'tc_digits') AS int), 4);
  DECLARE @n nvarchar(20) = CAST(@id AS nvarchar(20));
  RETURN ISNULL(@prefix, N'TC-') + RIGHT(REPLICATE(N'0', @digits) + @n, CASE WHEN LEN(@n) > @digits THEN LEN(@n) ELSE @digits END);
END
GO

CREATE TABLE applications (
  id int IDENTITY(1,1) PRIMARY KEY,
  name nvarchar(200) NOT NULL CHECK (LEN(LTRIM(RTRIM(name))) > 0),
  created_by nvarchar(60) NOT NULL DEFAULT dbo.fnAppUser(),
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT uq_applications_name UNIQUE (name)
);

-- Modules nest to any depth: parent_id NULL = module, otherwise sub module.
CREATE TABLE modules (
  id int IDENTITY(1,1) PRIMARY KEY,
  application_id int NOT NULL REFERENCES applications(id),
  parent_id int NULL,
  name nvarchar(200) NOT NULL CHECK (LEN(LTRIM(RTRIM(name))) > 0),
  parent_key AS ISNULL(parent_id, 0) PERSISTED,
  created_by nvarchar(60) NOT NULL DEFAULT dbo.fnAppUser(),
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT uq_modules_id_app UNIQUE (id, application_id),
  CONSTRAINT fk_modules_parent FOREIGN KEY (parent_id, application_id) REFERENCES modules (id, application_id)
);
CREATE UNIQUE INDEX uq_modules_name ON modules (application_id, parent_key, name);

CREATE TABLE testCases (
  id int IDENTITY(1,1) PRIMARY KEY,
  application_id int NOT NULL REFERENCES applications(id),
  module_id int NULL,
  description nvarchar(max) NOT NULL,
  expected_result nvarchar(max) NOT NULL DEFAULT N'',
  status nvarchar(40) NOT NULL DEFAULT N'Draft' REFERENCES reviewStatuses(name),
  created_by nvarchar(60) NOT NULL DEFAULT dbo.fnAppUser(),
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  updated_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT fk_testCases_module FOREIGN KEY (module_id, application_id) REFERENCES modules (id, application_id)
);
CREATE INDEX ix_testCases_app ON testCases (application_id, module_id);

CREATE TABLE testSteps (
  id int IDENTITY(1,1) PRIMARY KEY,
  test_case_id int NOT NULL REFERENCES testCases(id) ON DELETE CASCADE,
  position int NOT NULL,
  action nvarchar(max) NOT NULL DEFAULT N'',
  expected nvarchar(max) NOT NULL DEFAULT N''
);
CREATE INDEX ix_testSteps_tc ON testSteps (test_case_id);

CREATE TABLE sprints (
  id int IDENTITY(1,1) PRIMARY KEY,
  name nvarchar(200) NOT NULL CHECK (LEN(LTRIM(RTRIM(name))) > 0),
  created_by nvarchar(60) NOT NULL DEFAULT dbo.fnAppUser(),
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT uq_sprints_name UNIQUE (name)
);
CREATE TABLE sprintTestCases (
  sprint_id int NOT NULL REFERENCES sprints(id) ON DELETE CASCADE,
  test_case_id int NOT NULL REFERENCES testCases(id),
  PRIMARY KEY (sprint_id, test_case_id)
);
CREATE TABLE cycles (
  id int IDENTITY(1,1) PRIMARY KEY,
  sprint_id int NOT NULL REFERENCES sprints(id) ON DELETE CASCADE,
  cycle_no int NOT NULL,
  created_by nvarchar(60) NOT NULL DEFAULT dbo.fnAppUser(),
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT uq_cycles_no UNIQUE (sprint_id, cycle_no)
);
CREATE TABLE results (
  id int IDENTITY(1,1) PRIMARY KEY,
  cycle_id int NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
  test_case_id int NOT NULL REFERENCES testCases(id),
  status nvarchar(40) NOT NULL DEFAULT N'Not Run' REFERENCES runStatuses(name),
  actual_result nvarchar(max) NOT NULL DEFAULT N'',
  executed_by nvarchar(60) NOT NULL DEFAULT N'',
  started_at datetime2 NULL,
  finished_at datetime2 NULL,
  CONSTRAINT uq_results_cycle_tc UNIQUE (cycle_id, test_case_id)
);
CREATE TABLE resultSteps (
  id int IDENTITY(1,1) PRIMARY KEY,
  result_id int NOT NULL REFERENCES results(id) ON DELETE CASCADE,
  test_step_id int NOT NULL REFERENCES testSteps(id) ON DELETE CASCADE,
  actual nvarchar(max) NOT NULL DEFAULT N'',
  CONSTRAINT uq_resultSteps UNIQUE (result_id, test_step_id)
);

-- One owner per file. No cascades here (SQL Server forbids several cascade paths);
-- the server deletes a file's rows before deleting its owner (see purgeAttachments in routes.js).
CREATE TABLE attachments (
  id int IDENTITY(1,1) PRIMARY KEY,
  test_case_id int NULL REFERENCES testCases(id),
  test_step_id int NULL REFERENCES testSteps(id),
  result_id int NULL REFERENCES results(id),
  result_step_id int NULL REFERENCES resultSteps(id),
  file_name nvarchar(260) NOT NULL,
  stored_name varchar(64) NOT NULL,
  mime_type varchar(100) NOT NULL,
  size_bytes int NOT NULL,
  created_by nvarchar(60) NOT NULL DEFAULT dbo.fnAppUser(),
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT ck_attachments_one_owner CHECK (
    (CASE WHEN test_case_id IS NULL THEN 0 ELSE 1 END + CASE WHEN test_step_id IS NULL THEN 0 ELSE 1 END
     + CASE WHEN result_id IS NULL THEN 0 ELSE 1 END + CASE WHEN result_step_id IS NULL THEN 0 ELSE 1 END) = 1)
);

CREATE TABLE snapshotLog (
  id int IDENTITY(1,1) PRIMARY KEY,
  taken_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  file_name nvarchar(260) NOT NULL,
  status varchar(10) NOT NULL CHECK (status IN ('ok','failed')),
  message nvarchar(500) NOT NULL DEFAULT N'',
  taken_by nvarchar(60) NOT NULL DEFAULT dbo.fnAppUser()
);
GO
