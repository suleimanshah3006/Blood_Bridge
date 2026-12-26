alter table public.likes drop constraint likes_reaction_check;
update public.likes set reaction = case when reaction in ('blood','hope','strength') then 'strength' else 'ok' end;
alter table public.likes alter column reaction set default 'ok';
alter table public.likes add constraint likes_reaction_check check (reaction in ('ok','funny','strength','celebrate','sad'));
