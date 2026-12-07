'use strict';
// Read-only acceptance check for the two existing isolated fixture accounts.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createClient } = require('@supabase/supabase-js');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const [configPath, first, second] = process.argv.slice(2);
const config = read(configPath);
assert.equal(config.API_URL, 'http://127.0.0.1:56321');
const users = [read(first), read(second)];
assert.notEqual(users[0].id, users[1].id);
const client = createClient(config.API_URL, config.ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: (url, options) => {
    assert.equal(new URL(url).origin, config.API_URL);
    return fetch(url, { ...options, redirect: 'error' });
  } },
});
async function check(tab, key) {
  const query = () => client.from('community_my_' + tab + '_v1')
    .select(key + ',created_at', { count: 'exact' })
    .order('created_at', { ascending: false }).order(key, { ascending: false });
  const { data: expected, count, error } = await query().limit(100);
  assert.ifError(error);
  assert.ok(count > 0 && count <= 100, 'fixture size outside the test contract');
  const ids = [];
  let cursor;
  // Deliberately small pages exercise tied timestamps even with a small fixture.
  while (ids.length < count) {
    let page = query().limit(2);
    if (cursor) page = page.or(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},${key}.lt.${cursor[key]})`);
    const result = await page;
    assert.ifError(result.error);
    assert.equal(result.count, count - ids.length);
    assert.ok(result.data.length);
    ids.push(...result.data.map(row => row[key]));
    cursor = result.data.at(-1);
  }
  assert.deepEqual(ids, expected.map(row => row[key]));
  assert.equal(new Set(ids).size, count);
  return ids;
}
async function run() {
  const results = [];
  for (const index of [0, 1, 0]) {
    const u = users[index];
    const { data, error } = await client.auth.signInWithPassword({ email: u.email, password: u.pass });
    assert.ifError(error);
    assert.equal(data.user.id, u.id);
    const lists = [];
    for (const [tab, key] of [['posts', 'post_id'], ['comments', 'comment_id'], ['commented_posts', 'post_id']]) {
      lists.push(await check(tab, key));
    }
    results.push(lists);
    console.log(index ? 'B' : 'A', lists.map(rows => rows.length).join('/'));
  }
  assert.deepEqual(results[0], results[2]);
  for (const n of [0, 1]) assert.ok(results[1][n].every(id => !results[0][n].includes(id)));
  // Commented-post IDs can legitimately coincide across authors.
  console.log('PASS: isolated sessions, per-view counts, ordered page parity, A/B/A');
}
run().catch(error => { console.error(error.name, 'isolated activity verification failed'); process.exitCode = 1; });
