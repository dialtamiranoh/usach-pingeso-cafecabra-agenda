import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

const server = await createServer({ configFile: 'frontend/vite.config.ts', server: { middlewareMode: true }, appType: 'custom' });
try {
  const { toCatalogItem, isCatalogItemAvailable, availableCatalogSessions, firstAvailableCatalogDate } = await server.ssrLoadModule('/frontend/src/features/catalog/catalog-data.ts');
  const { CatalogPage } = await server.ssrLoadModule('/frontend/src/pages/CatalogPage.tsx');
  const now = new Date('2026-12-10T12:00:00Z'); // 09:00 en Santiago en esta fecha.
  const day = (date, schedule = '10:00-12:00') => ({ id: date, date, schedule });
  const edition = (id, dates, remainingSeats = 4, status = 'ABIERTO') => ({ id, capacity: 4, remainingSeats, status, dates });
  function item(editions, changes = {}) {
    return toCatalogItem({
      id: '1', title: 'Curso disponible', description: 'Experiencia de café', type: 'Curso', status: 'ABIERTO',
      price: 65000, capacity: 4, remainingSeats: 4, requiresPayment: true, location: 'Café Cabra',
      instructors: ['Docente'], includes: '', certificate: false, image: null, images: [],
      dateMode: 'INDEPENDIENTES', dates: editions.flatMap(e => e.dates), editions, ...changes,
    });
  }
  assert.equal(isCatalogItemAvailable(item([edition('past', [day('2026-12-09')])]), now), false);
  assert.equal(isCatalogItemAvailable(item([edition('future', [day('2026-12-11')])]), now), true);
  for (const status of ['BORRADOR', 'CERRADO', 'CANCELADO'])
    assert.equal(isCatalogItemAvailable(item([edition('future', [day('2026-12-11')])], { status }), now), false);
  for (const status of ['CERRADO', 'CANCELADO'])
    assert.equal(isCatalogItemAvailable(item([edition('closed', [day('2026-12-11')], 4, status)]), now), false);
  assert.equal(isCatalogItemAvailable(item([edition('full', [day('2026-12-11')], 0)]), now), false);
  assert.equal(isCatalogItemAvailable(item([edition('unlimited', [day('2026-12-11')], null)]), now), true);
  assert.equal(isCatalogItemAvailable(item([edition('unknown', [day('2026-12-11', null)])]), now), false);
  assert.equal(isCatalogItemAvailable(item([]), now), false);
  assert.equal(isCatalogItemAvailable(item([edition('morning', [day('2026-12-10', '08:00-10:00')])]), now), false);
  assert.equal(isCatalogItemAvailable(item([edition('starting', [day('2026-12-10', '09:00-11:00')])]), now), false);
  assert.equal(isCatalogItemAvailable(item([edition('later', [day('2026-12-10', '09:01-11:00')])]), now), true);
  // No se permite sumarse a la segunda jornada de una edición ya iniciada.
  assert.equal(isCatalogItemAvailable(item([edition('intensive', [day('2026-12-09'), day('2026-12-11')])]), now), false);
  const mixed = item([edition('old', [day('2026-11-01')]), edition('full', [day('2026-12-11')], 0), edition('next', [day('2026-12-15')])]);
  assert.equal(isCatalogItemAvailable(mixed, now), true);
  assert.deepEqual(availableCatalogSessions(mixed, now).map(s => s.id), ['next']);
  assert.equal(firstAvailableCatalogDate(mixed, now), '2026-12-15');
  // El filtro del inicio no elimina datos del detalle ni de las inscripciones.
  assert.equal(mixed.sessions.length, 3);
  assert.equal(mixed.editions.length, 3);
  // Se usa Santiago aunque la fecha UTC ya sea el día siguiente.
  assert.equal(isCatalogItemAvailable(item([edition('night', [day('2026-12-10', '23:00-23:59')])]), new Date('2026-12-11T01:00:00Z')), true);

  const render = (items, options = {}) => renderToStaticMarkup(React.createElement(MemoryRouter, null,
    React.createElement(CatalogPage, { items, loading: false, error: '', retry: () => {}, ...options })));
  const old = item([edition('old', [day('2020-01-01')])], { title: 'Curso finalizado que no debe aparecer' });
  const future = item([edition('new', [day('2999-01-01')])], { id: 'future', title: 'Curso futuro visible' });
  const full = item([edition('full', [day('2999-01-01')], 0)], { id: 'full', title: 'Curso agotado oculto' });
  const draft = item([edition('draft', [day('2999-01-01')])], { id: 'draft', status: 'BORRADOR', title: 'Borrador oculto' });
  const empty = render([old, full, draft]);
  assert.ok(empty.includes('Próximamente, nuevos cursos y catas'));
  assert.ok(empty.includes('Por el momento no hay actividades con inscripciones disponibles.'));
  assert.ok(!empty.includes('data-testid="course-card"'));
  assert.ok(!empty.includes('Ordenar por'));
  assert.ok(!empty.includes(old.title));
  const loaded = render([old, future, full, draft]);
  assert.ok(loaded.includes(future.title));
  for (const hidden of [old, full, draft]) assert.ok(!loaded.includes(hidden.title));
  assert.equal((loaded.match(/data-testid="course-card"/g) ?? []).length, 1);
  assert.ok(!loaded.includes('Próximamente, nuevos cursos y catas'));
  assert.ok(!render([], { loading: true }).includes('Próximamente, nuevos cursos y catas'));
  const failure = render([], { error: 'Error de prueba' });
  assert.ok(failure.includes('Error de prueba'));
  assert.ok(!failure.includes('Próximamente, nuevos cursos y catas'));
  console.log('OK: solo actividades abiertas, futuras y con cupos; ediciones independientes y conjuntas; hora de Chile; orden por próxima edición; aviso sin disponibilidad, carga y error. Sin modificar datos.');
} finally { await server.close(); }
