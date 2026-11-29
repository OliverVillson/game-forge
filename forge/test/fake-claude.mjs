#!/usr/bin/env node
// Stand-in for the claude command in tests: prints a few stream-json events.
const args = process.argv.slice(2);
const sid = args[args.indexOf('--session-id') + 1] || args[args.indexOf('--resume') + 1];
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
out({ type: 'system', subtype: 'init', session_id: sid });
out({ type: 'assistant', message: { content: [{ type: 'text', text: 'Working on it' }, { type: 'tool_use', id: 't1', name: 'Write', input: { file_path: '/x/design/gdd.md' } }] } });
out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: 'denied' }] } });
out({ type: 'result', subtype: 'success', is_error: false, result: 'done', structured_output: { status: 'done', summary: 'ok', model: args[args.indexOf('--model') + 1] }, num_turns: 2, duration_ms: 5, total_cost_usd: 0.01, permission_denials: [{ tool_name: 'Bash', tool_input: { command: 'ls' } }] });
