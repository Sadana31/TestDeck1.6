-- Clean up leftovers of an interrupted earlier run, then create (drop and create if the object exists).
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name=N'uq_testCases_code' AND object_id=OBJECT_ID(N'testCases')) DROP INDEX uq_testCases_code ON testCases;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name=N'uq_sprints_code' AND object_id=OBJECT_ID(N'sprints')) DROP INDEX uq_sprints_code ON sprints;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name=N'uq_cycles_code' AND object_id=OBJECT_ID(N'cycles')) DROP INDEX uq_cycles_code ON cycles;
IF OBJECT_ID(N'userApps', N'U') IS NOT NULL DROP TABLE userApps;
IF OBJECT_ID(N'userProjects', N'U') IS NOT NULL DROP TABLE userProjects;
IF OBJECT_ID(N'userRoles', N'U') IS NOT NULL DROP TABLE userRoles;
IF OBJECT_ID(N'projects', N'U') IS NOT NULL DROP TABLE projects;
GO
-- v1.6: projects, application short codes, stored test case codes, run/cycle ids, several roles per user, per-user project/app access.
CREATE TABLE projects (
  id int IDENTITY(1,1) PRIMARY KEY,
  name nvarchar(200) NOT NULL CHECK (LEN(LTRIM(RTRIM(name))) > 0),
  code nvarchar(10) NOT NULL,
  created_by nvarchar(60) NOT NULL DEFAULT dbo.fnAppUser(),
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT uq_projects_name UNIQUE (name)
);
GO
INSERT INTO projects (name, code, created_by) VALUES (N'Default project', N'DEF', N'system');
GO
ALTER TABLE applications ADD project_id int NULL REFERENCES projects(id), short_code nvarchar(10) NULL;
GO
UPDATE applications SET project_id = (SELECT TOP 1 id FROM projects ORDER BY id), short_code = UPPER(LEFT(REPLACE(name, N' ', N''), 3));
GO
ALTER TABLE applications ALTER COLUMN project_id int NOT NULL;
GO
ALTER TABLE applications ALTER COLUMN short_code nvarchar(10) NOT NULL;
GO
ALTER TABLE applications DROP CONSTRAINT uq_applications_name;
GO
ALTER TABLE applications ADD CONSTRAINT uq_applications_name UNIQUE (project_id, name);
GO
-- Test case codes are now stored, so every application can have its own prefix (APP-0001).
ALTER TABLE testCases ADD tc_code nvarchar(40) NULL;
GO
UPDATE testCases SET tc_code = dbo.fnTcCode(id);
GO
ALTER TABLE testCases ALTER COLUMN tc_code nvarchar(40) NOT NULL;
GO
CREATE UNIQUE INDEX uq_testCases_code ON testCases (tc_code);
GO
ALTER FUNCTION dbo.fnTcCode(@id int) RETURNS nvarchar(80) AS
BEGIN
  RETURN (SELECT tc_code FROM testCases WHERE id = @id);
END
GO
-- Test run and cycle ids, e.g. DEF-R0001 and DEF-R0001-C1.
ALTER TABLE sprints ADD code nvarchar(40) NULL;
GO
ALTER TABLE cycles ADD code nvarchar(60) NULL;
GO
UPDATE sprints SET code = N'RUN-R' + RIGHT(N'0000' + CAST(id AS nvarchar(10)), 4);
GO
UPDATE c SET code = s.code + N'-C' + CAST(c.cycle_no AS nvarchar(10)) FROM cycles c JOIN sprints s ON s.id = c.sprint_id;
GO
ALTER TABLE sprints ALTER COLUMN code nvarchar(40) NOT NULL;
GO
ALTER TABLE cycles ALTER COLUMN code nvarchar(60) NOT NULL;
GO
CREATE UNIQUE INDEX uq_sprints_code ON sprints (code);
GO
CREATE UNIQUE INDEX uq_cycles_code ON cycles (code);
GO
-- A user can have several roles (users.role_name stays the main one: it decides the landing page).
CREATE TABLE userRoles (
  userid nvarchar(40) NOT NULL REFERENCES users(userid) ON DELETE CASCADE,
  role_name nvarchar(40) NOT NULL REFERENCES roles(name),
  PRIMARY KEY (userid, role_name)
);
GO
INSERT INTO userRoles (userid, role_name) SELECT userid, role_name FROM users;
GO
-- Which projects / applications a user may see: all, selected projects (with all their applications) or selected applications.
ALTER TABLE users ADD access_mode varchar(10) NOT NULL DEFAULT 'all' CHECK (access_mode IN ('all','projects','apps'));
GO
CREATE TABLE userProjects (
  userid nvarchar(40) NOT NULL REFERENCES users(userid) ON DELETE CASCADE,
  project_id int NOT NULL REFERENCES projects(id),
  PRIMARY KEY (userid, project_id)
);
GO
CREATE TABLE userApps (
  userid nvarchar(40) NOT NULL REFERENCES users(userid) ON DELETE CASCADE,
  application_id int NOT NULL REFERENCES applications(id),
  PRIMARY KEY (userid, application_id)
);
GO
