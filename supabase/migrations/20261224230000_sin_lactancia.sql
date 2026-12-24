-- Ya no hay lactancia: fuera esas menciones de los trucos y pasos del recetario.
do $$
declare c record;
begin
  for c in select * from (values
    ('Si queréis cero alcohol por la lactancia, ', 'Si queréis cero alcohol, '),
    ('Salsa César con yogur en vez de huevo crudo: igual de sabrosa y segura en la lactancia.', 'Salsa César con yogur en vez de huevo: igual de sabrosa y más ligera.'),
    (' Espinacas y garbanzos dan hierro, que viene bien en la lactancia.', ' Y espinacas y garbanzos dan hierro.'),
    ('omega 3 y poco mercurio: ideal en la lactancia y de las más baratas.', 'omega 3, y de los más baratos.'),
    ('hasta que la clara y también la yema estén cuajadas (por la lactancia, mejor bien hechas).', 'hasta que cuaje la clara; la yema, como más os guste.'),
    ('Mayonesa de bote: la casera lleva huevo crudo, mejor evitarla mientras Rut da el pecho.', 'Con mayonesa casera recién hecha gana mucho; la de bote también vale.'),
    ('hasta que esté cuajada por dentro (por la lactancia, mejor sin centro líquido).', 'hasta que esté cuajada por dentro, o un poco menos si os gusta jugosa.'),
    ('Atún claro de lata, sí; atún rojo, no, durante la lactancia.', 'Con un buen atún en aceite, el propio aceite sirve para el aliño.')
  ) as t (antes, despues) loop
    update public.recetario
    set truco = replace(truco, c.antes, c.despues),
        pasos = (select array_agg(replace(p, c.antes, c.despues) order by i) from unnest(pasos) with ordinality as x (p, i))
    where strpos(truco, c.antes) > 0 or exists (select 1 from unnest(pasos) p where strpos(p, c.antes) > 0);
  end loop;
end $$;
