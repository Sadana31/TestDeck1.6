-- v1.7: the language each person chose is kept with the account.
IF COL_LENGTH('users','lang') IS NOT NULL ALTER TABLE users DROP COLUMN lang;
GO
ALTER TABLE users ADD lang nvarchar(10) NULL;
GO
