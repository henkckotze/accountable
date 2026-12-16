import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { runAll } from './run-all.mjs'

const WORDS = { summary: 'Summary', steps: 'steps', allPassed: 'All passed.' }

function step(name, exitCode) {
  return { name, title: `Running ${name}`, command: `node -e "process.exit(${exitCode})"` }
}

function run(steps) {
  const lines = []
  const exitCode = runAll(steps, WORDS, (line) => lines.push(line.trim()))
  return { exitCode, lines }
}

describe('runAll', () => {
  test('passes when every step passes', () => {
    const { exitCode, lines } = run([step('first', 0), step('second', 0)])
    assert.equal(exitCode, 0)
    assert.deepEqual(lines.slice(-4), ['[accountable] Summary:', 'passed  first', 'passed  second', '[accountable] All passed.'])
  })

  test('runs the later steps after one fails, and fails', () => {
    const { exitCode, lines } = run([step('first', 1), step('second', 0)])
    assert.equal(exitCode, 1)
    assert.ok(lines.includes('[accountable] Running second: node -e "process.exit(0)"'))
    assert.deepEqual(lines.slice(-3), ['FAILED  first', 'passed  second', '[accountable] 1 of 2 steps failed.'])
  })

  test('stops at once when Ctrl+C stops a step', () => {
    const { exitCode, lines } = run([step('first', 130), step('second', 0)])
    assert.equal(exitCode, 130)
    assert.ok(!lines.some((line) => line.includes('second')))
  })
})
