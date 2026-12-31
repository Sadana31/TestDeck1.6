-- Clean up leftovers of an interrupted earlier run, then create (drop and create if the object exists).
IF OBJECT_ID(N'mailLog', N'U') IS NOT NULL DROP TABLE mailLog;
IF OBJECT_ID(N'sessions', N'U') IS NOT NULL DROP TABLE sessions;
IF OBJECT_ID(N'devices', N'U') IS NOT NULL DROP TABLE devices;
IF OBJECT_ID(N'operatingSystems', N'U') IS NOT NULL DROP TABLE operatingSystems;
IF OBJECT_ID(N'environments', N'U') IS NOT NULL DROP TABLE environments;
GO
-- TestDeck v1.4: sign-in with passwords / LDAP, environments, operating systems, devices, themes, email.
-- Applied automatically by the server on start (safe to upgrade from v1.3).

ALTER TABLE settings ALTER COLUMN setting_value nvarchar(max) NOT NULL;
GO

ALTER TABLE users ADD
  password_hash nvarchar(300) NULL,
  auth_type varchar(10) NOT NULL CONSTRAINT df_users_auth DEFAULT 'local',
  must_change bit NOT NULL CONSTRAINT df_users_must DEFAULT 0,
  display_name nvarchar(100) NULL,
  email nvarchar(200) NULL;
GO

-- Settings added in v1.4. Secrets (ldap_bind_password, smtp_password) are stored encrypted by the server.
INSERT INTO settings (setting_key, setting_value) VALUES
  ('theme', N'{}'),
  ('ldap_enabled', N'0'), ('ldap_url', N''), ('ldap_base_dn', N''), ('ldap_bind_dn', N''), ('ldap_bind_password', N''),
  ('ldap_user_filter', N'(|(sAMAccountName={user})(userPrincipalName={user}))'), ('ldap_bind_template', N''), ('ldap_tls_verify', N'1'),
  ('ldap_name_attr', N'displayName'), ('ldap_mail_attr', N'mail'), ('ldap_default_role', N'readonly'),
  ('mail_enabled', N'0'), ('mail_to', N''), ('mail_from', N''), ('mail_statuses', N'Pass,Fail,Blocked'),
  ('smtp_host', N''), ('smtp_port', N'587'), ('smtp_secure', N'0'), ('smtp_tls_verify', N'1'),
  ('smtp_user', N''), ('smtp_password', N'');
GO

CREATE TABLE environments (
  id int IDENTITY(1,1) PRIMARY KEY, name nvarchar(80) NOT NULL CONSTRAINT uq_environments_name UNIQUE,
  active bit NOT NULL DEFAULT 1, sort int NOT NULL DEFAULT 0);
CREATE TABLE operatingSystems (
  id int IDENTITY(1,1) PRIMARY KEY, name nvarchar(80) NOT NULL CONSTRAINT uq_operatingSystems_name UNIQUE,
  active bit NOT NULL DEFAULT 1, sort int NOT NULL DEFAULT 0);
CREATE TABLE devices (
  id int IDENTITY(1,1) PRIMARY KEY, name nvarchar(80) NOT NULL CONSTRAINT uq_devices_name UNIQUE,
  active bit NOT NULL DEFAULT 1, sort int NOT NULL DEFAULT 0);
INSERT INTO environments (name, sort) VALUES (N'alpha',1),(N'beta',2),(N'gamma',3);
INSERT INTO operatingSystems (name, sort) VALUES (N'windows',1),(N'mac',2),(N'linux',3),(N'android',4),(N'ios',5);
INSERT INTO devices (name, sort) VALUES (N'Samsung S24',1),(N'iPhone 18',2),(N'Google Pixel 9',3),(N'iPad Pro',4);
GO

-- A test run (table sprints) has defaults; every result copies them and the tester can change them.
ALTER TABLE sprints ADD
  environment_id int NULL CONSTRAINT fk_sprints_env REFERENCES environments(id),
  os_id int NULL CONSTRAINT fk_sprints_os REFERENCES operatingSystems(id),
  device_id int NULL CONSTRAINT fk_sprints_device REFERENCES devices(id);
ALTER TABLE results ADD
  environment_id int NULL CONSTRAINT fk_results_env REFERENCES environments(id),
  os_id int NULL CONSTRAINT fk_results_os REFERENCES operatingSystems(id),
  device_id int NULL CONSTRAINT fk_results_device REFERENCES devices(id);
GO

CREATE TABLE sessions (
  token_hash char(64) NOT NULL PRIMARY KEY,
  userid nvarchar(40) NOT NULL REFERENCES users(userid) ON DELETE CASCADE,
  created_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  expires_at datetime2 NOT NULL
);
CREATE TABLE mailLog (
  id int IDENTITY(1,1) PRIMARY KEY,
  sent_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  to_addr nvarchar(500) NOT NULL,
  subject nvarchar(300) NOT NULL,
  status varchar(10) NOT NULL CHECK (status IN ('ok','failed')),
  message nvarchar(500) NOT NULL DEFAULT N'',
  result_id int NULL
);
GO

-- Wording: sprint -> test run (the table names stay as they are).
UPDATE roles SET label = N'Test Runs' WHERE name = N'sprinter' AND label = N'Sprints';
UPDATE permissions SET label = N'Create test runs and cycles' WHERE code = 'sprint.write';
UPDATE permissions SET label = N'Delete test runs' WHERE code = 'sprint.delete';
-- Monitoring now lives in Settings (admin only), so it is no longer a landing page.
UPDATE roles SET landing_page = 'dashboard' WHERE landing_page = 'monitoring';
GO
