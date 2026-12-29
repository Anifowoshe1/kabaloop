-- Read-only. Shows the chat bucket setting and every Storage access rule.
select 'bucket' as kind, id as name, case when public then 'PUBLIC' else 'private' end as detail, '' as rule
from storage.buckets where id = 'chat-media'
union all
select 'policy', policyname, cmd || ' for ' || array_to_string(roles, ','), coalesce(qual, with_check)
from pg_policies where schemaname = 'storage' and tablename = 'objects'
order by 1, 2;
