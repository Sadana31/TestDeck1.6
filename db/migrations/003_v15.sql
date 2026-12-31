-- Clean up leftovers of an interrupted earlier run, then create (drop and create if the object exists).
IF OBJECT_ID(N'sprintSuites', N'U') IS NOT NULL DROP TABLE sprintSuites;
IF OBJECT_ID(N'testSuiteCases', N'U') IS NOT NULL DROP TABLE testSuiteCases;
IF OBJECT_ID(N'testSuites', N'U') IS NOT NULL DROP TABLE testSuites;
IF OBJECT_ID(N'testTypes', N'U') IS NOT NULL DROP TABLE testTypes;
GO
-- v1.5: test types, test suites, run assignee, explicit completion, personal theme, statistics/time permissions.
CREATE TABLE testTypes (
  id int IDENTITY(1,1) PRIMARY KEY,
  name nvarchar(80) NOT NULL CHECK (LEN(LTRIM(RTRIM(name))) > 0),
  active bit NOT NULL DEFAULT 1,
  sort int NOT NULL DEFAULT 0,
  CONSTRAINT uq_testTypes_name UNIQUE (name)
);
GO
INSERT INTO testTypes (name, sort) VALUES (N'Regression', 1), (N'Smoke', 2);
GO
ALTER TABLE testCases ADD type_id int NULL REFERENCES testTypes(id);
GO
CREATE TABLE testSuites (
  id int IDENTITY(1,1) PRIMARY KEY,
  name nvarchar(200) NOT NULL CHECK (LEN(LTRIM(RTRIM(name))) > 0),
  description nvarchar(1000) NOT NULL DEFAULT N'',
  created_by nvarchar(60) NOT NULL DEFAULT dbo.fnAppUser(),
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT uq_testSuites_name UNIQUE (name)
);
GO
CREATE TABLE testSuiteCases (
  suite_id int NOT NULL REFERENCES testSuites(id) ON DELETE CASCADE,
  test_case_id int NOT NULL REFERENCES testCases(id),
  PRIMARY KEY (suite_id, test_case_id)
);
GO
CREATE TABLE sprintSuites (
  sprint_id int NOT NULL REFERENCES sprints(id) ON DELETE CASCADE,
  suite_id int NOT NULL REFERENCES testSuites(id),
  PRIMARY KEY (sprint_id, suite_id)
);
GO
ALTER TABLE sprints ADD assignee nvarchar(40) NULL REFERENCES users(userid), completed_at datetime2 NULL, completed_by nvarchar(60) NULL;
GO
ALTER TABLE cycles ADD completed_at datetime2 NULL, completed_by nvarchar(60) NULL;
GO
ALTER TABLE users ADD theme nvarchar(max) NULL;
GO
INSERT INTO permissions VALUES ('stats.view', N'View statistics and reports'), ('time.view', N'View execution time');
GO
INSERT INTO rolePermissions (role_name, permission_code) VALUES (N'admin','stats.view'), (N'admin','time.view');
GO
INSERT INTO roles VALUES (N'timeviewer', N'Time Tracking', 'dashboard', 0);
GO
INSERT INTO rolePermissions (role_name, permission_code) VALUES (N'timeviewer','time.view');
GO
-- Cycles that were already finished stay finished.
UPDATE cycles SET completed_at = SYSUTCDATETIME(), completed_by = N'system'
WHERE id IN (SELECT c.id FROM cycles c JOIN results r ON r.cycle_id=c.id GROUP BY c.id
             HAVING SUM(CASE WHEN r.status IN (N'Not Run', N'Running') THEN 1 ELSE 0 END) = 0);
GO
