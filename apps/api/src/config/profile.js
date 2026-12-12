/**
 * An instance profile names which model to load and the defaults for the
 * conformance run and the generator. Nothing under `src` reads the domain:
 * adding one is a model file and a profile, both JSON.
 */

import { readFileSync } from 'node:fs';

import { KeisanError } from '../errors.js';
import { loadModel } from '../model/load.js';

const PROFILE_DIR = new URL('../../../../profiles/', import.meta.url);
const MODEL_DIR = new URL('../../../../models/', import.meta.url);

function readJson(url, kind, name) {
  try {
    return JSON.parse(readFileSync(url, 'utf8'));
  } catch (cause) {
    throw new KeisanError(`unknown_${kind}`, `cannot read ${kind} ${name}`, {
      name,
      cause: cause.message,
    });
  }
}

export function loadProfile(name = 'forecast') {
  const document = readJson(new URL(`${name}.json`, PROFILE_DIR), 'model', name);
  for (const field of ['name', 'model']) {
    if (typeof document[field] !== 'string' || document[field].length === 0) {
      throw new KeisanError('model_invalid', `profile ${name} needs a ${field}`, { name, field });
    }
  }

  return Object.freeze({
    name: document.name,
    modelFile: document.model,
    port: document.port ?? 4300,
    conformance: Object.freeze({
      orders: document.conformance?.orders ?? 100,
      seed: document.conformance?.seed ?? 1,
    }),
    generated: Object.freeze({
      seed: document.generated?.seed ?? 1,
      sheets: document.generated?.sheets ?? 4,
      rows: document.generated?.rows ?? 40,
      columns: document.generated?.columns ?? 6,
      cycles: document.generated?.cycles ?? 0,
    }),
    workbook() {
      return loadModel(readJson(new URL(`${document.model}.json`, MODEL_DIR), 'model', document.model));
    },
  });
}

export function profileFromArgv(argv = process.argv.slice(2)) {
  const named = argv.find((argument) => argument.startsWith('--profile='));
  return loadProfile(named ? named.slice('--profile='.length) : 'forecast');
}

export function flag(argv, name, fallback) {
  const found = argv.find((argument) => argument.startsWith(`--${name}=`));
  if (!found) return fallback;
  const raw = found.slice(name.length + 3);
  const asNumber = Number(raw);
  return Number.isFinite(asNumber) && raw.trim() !== '' ? asNumber : raw;
}

export function has(argv, name) {
  return argv.includes(`--${name}`);
}
