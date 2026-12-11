import { describe, expect, it } from 'vitest';
import { createIesSchema } from './create-ies.schema.js';
import { updateIesSchema } from './update-ies.schema.js';

describe('createIesSchema', () => {
  const valid = { nombre: 'Universidad', nit: '890102257-3' };

  it('normalizes the name and the NIT', () => {
    expect(
      createIesSchema.parse({ nombre: '  Universidad ', nit: ' 890 - 3 ' }),
    ).toEqual({ nombre: 'Universidad', nit: '890-3' });
  });

  it.each([
    ['a blank name', { ...valid, nombre: '  ' }],
    ['a blank NIT', { ...valid, nit: '  ' }],
    ['an unknown property', { ...valid, estado: 'ACTIVA' }],
    ['an invalid email', { ...valid, datosContacto: { correo: 'x' } }],
  ])('rejects %s', (_case, body) => {
    expect(createIesSchema.safeParse(body).success).toBe(false);
  });
});

describe('updateIesSchema', () => {
  it('requires a field to change besides the reason', () => {
    expect(updateIesSchema.safeParse({}).success).toBe(false);
    expect(updateIesSchema.safeParse({ motivo: 'Ajuste' }).success).toBe(false);
    expect(updateIesSchema.safeParse({ datosContacto: null }).success).toBe(
      true,
    );
  });

  it('rejects an unknown status', () => {
    expect(updateIesSchema.safeParse({ estado: 'OTRO' }).success).toBe(false);
  });
});
