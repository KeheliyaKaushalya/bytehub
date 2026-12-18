-- Read-only metadata, no customer records or credentials.
select c.table_name,c.column_name,c.data_type,c.is_nullable,t.rowsecurity,
 (select string_agg(policyname, ', ') from pg_policies where schemaname='public' and tablename=c.table_name) as policies
from information_schema.columns c join pg_tables t on t.schemaname=c.table_schema and t.tablename=c.table_name
where c.table_schema='public' order by c.table_name,c.ordinal_position;
