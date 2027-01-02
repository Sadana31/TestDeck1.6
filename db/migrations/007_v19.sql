-- v1.9: reviewer permission and role, unique application short forms, requirement id on suites, story link on test cases, log settings.
IF NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'tc.review') INSERT INTO permissions VALUES ('tc.review', N'Set test cases to Reviewed');
GO
IF NOT EXISTS (SELECT 1 FROM roles WHERE name = N'reviewer') INSERT INTO roles VALUES (N'reviewer', N'Reviewer', 'test-cases', 0);
GO
INSERT INTO rolePermissions (role_name, permission_code)
SELECT v.r, 'tc.review' FROM (VALUES (N'admin'), (N'manager'), (N'reviewer')) v(r)
WHERE EXISTS (SELECT 1 FROM roles WHERE name = v.r) AND NOT EXISTS (SELECT 1 FROM rolePermissions WHERE role_name = v.r AND permission_code = 'tc.review');
GO
-- Short forms must be unique inside a project: number the later duplicates (ABC, ABC2, ABC3 ...), then enforce it.
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'uq_applications_short' AND object_id = OBJECT_ID(N'applications')) DROP INDEX uq_applications_short ON applications;
GO
;WITH d AS (SELECT id, short_code, ROW_NUMBER() OVER (PARTITION BY project_id, short_code ORDER BY id) AS n FROM applications)
UPDATE a SET short_code = LEFT(d.short_code, 10 - LEN(CAST(d.n AS varchar(5)))) + CAST(d.n AS varchar(5)) FROM applications a JOIN d ON d.id = a.id WHERE d.n > 1;
GO
CREATE UNIQUE INDEX uq_applications_short ON applications (project_id, short_code);
GO
IF COL_LENGTH('testSuites', 'requirement_id') IS NULL ALTER TABLE testSuites ADD requirement_id nvarchar(100) NULL;
GO
IF COL_LENGTH('testCases', 'story_url') IS NULL ALTER TABLE testCases ADD story_url nvarchar(500) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM settings WHERE setting_key = 'log_keep') INSERT INTO settings (setting_key, setting_value) VALUES ('log_keep', '10');
GO
IF NOT EXISTS (SELECT 1 FROM settings WHERE setting_key = 'log_max_mb') INSERT INTO settings (setting_key, setting_value) VALUES ('log_max_mb', '5');
GO
