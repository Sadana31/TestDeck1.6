-- v1.5: the person who executes is chosen per test case inside a run (not once for the whole run).
ALTER TABLE results ADD assignee nvarchar(40) NULL REFERENCES users(userid);
GO
