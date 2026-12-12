jest.mock('../src/models/usuario', () => {
  const actual = jest.requireActual('../src/models/usuario');
  return { ...actual, Usuario: { findOne: jest.fn(), findById: jest.fn(), create: jest.fn() } };
});
jest.mock('../src/models/membresia', () => {
  const actual = jest.requireActual('../src/models/membresia');
  return { ...actual, Membresia: { findOne: jest.fn(), create: jest.fn(), exists: jest.fn() } };
});

const { Usuario } = require('../src/models/usuario');
const { Membresia } = require('../src/models/membresia');
const { getMember, createMember, updateMember, revokeMember } = require('../src/services/usuarioService');

const ACTOR_ID = '64a000000000000000000001';
const TARGET_ID = '64a000000000000000000002';
const STATION_ID = '64b000000000000000000001';
const ORG_ID = '64c000000000000000000001';

const actor = (role) => ({ userId: ACTOR_ID, stationId: STATION_ID, organizationId: ORG_ID, role });

const fakeUser = (overrides = {}) => {
  const data = { _id: TARGET_ID, nombre: 'Luis', email: 'luis@kore.co', ...overrides };
  return { ...data, save: jest.fn().mockResolvedValue(), toJSON: () => ({ _id: data._id, nombre: data.nombre, email: data.email }) };
};

const fakeMembership = (rol, overrides = {}) => ({
  usuario: TARGET_ID,
  estacion: STATION_ID,
  organizacion: ORG_ID,
  rol,
  estado: 'ACTIVE',
  save: jest.fn().mockResolvedValue(),
  ...overrides
});

beforeEach(() => jest.clearAllMocks());

describe('usuarioService — aislamiento por estación', () => {
  it('busca la membresía del objetivo solo en la estación del actor', async () => {
    Membresia.findOne.mockResolvedValue(fakeMembership('OPERARIO'));
    Usuario.findById.mockResolvedValue(fakeUser());

    const user = await getMember(actor('ADMIN'), TARGET_ID);

    expect(Membresia.findOne).toHaveBeenCalledWith({ usuario: TARGET_ID, estacion: STATION_ID, estado: { $ne: 'REVOKED' } });
    expect(user).toMatchObject({ _id: TARGET_ID, role: 'OPERARIO' });
  });

  it('responde 404 si el usuario pertenece a otra estación', async () => {
    Membresia.findOne.mockResolvedValue(null);
    await expect(getMember(actor('ADMIN'), TARGET_ID)).rejects.toMatchObject({ statusCode: 404 });
    expect(Usuario.findById).not.toHaveBeenCalled();
  });
});

describe('usuarioService.createMember', () => {
  const input = { nombre: 'Luis', email: 'Luis@Kore.co', password: 'segura123', role: 'OPERARIO' };

  it('crea usuario y membresía en la estación y organización del actor', async () => {
    Usuario.findOne.mockResolvedValue(null);
    Usuario.create.mockResolvedValue(fakeUser());
    Membresia.create.mockImplementation(async (data) => ({ ...data, estado: 'ACTIVE' }));

    const user = await createMember(actor('ADMIN'), input);

    expect(Usuario.create).toHaveBeenCalledWith(expect.objectContaining({ email: 'luis@kore.co', estado: 'ACTIVE' }));
    expect(Membresia.create).toHaveBeenCalledWith(expect.objectContaining({
      usuario: TARGET_ID, estacion: STATION_ID, organizacion: ORG_ID, rol: 'OPERARIO', creadaPor: ACTOR_ID
    }));
    expect(user.role).toBe('OPERARIO');
  });

  it('impide que un ADMIN cree un PROPIETARIO', async () => {
    await expect(createMember(actor('ADMIN'), { ...input, role: 'PROPIETARIO' })).rejects.toMatchObject({ statusCode: 403 });
    expect(Usuario.create).not.toHaveBeenCalled();
  });

  it('permite que un PROPIETARIO cree otro PROPIETARIO', async () => {
    Usuario.findOne.mockResolvedValue(null);
    Usuario.create.mockResolvedValue(fakeUser());
    Membresia.create.mockImplementation(async (data) => ({ ...data, estado: 'ACTIVE' }));
    await expect(createMember(actor('PROPIETARIO'), { ...input, role: 'PROPIETARIO' })).resolves.toMatchObject({ role: 'PROPIETARIO' });
  });

  it('vincula un usuario existente sin cambiar su contraseña', async () => {
    const existing = fakeUser();
    Usuario.findOne.mockResolvedValue(existing);
    Membresia.findOne.mockResolvedValue(null);
    Membresia.create.mockImplementation(async (data) => ({ ...data, estado: 'ACTIVE' }));

    await createMember(actor('ADMIN'), input);

    expect(Usuario.create).not.toHaveBeenCalled();
    expect(existing.save).not.toHaveBeenCalled();
  });

  it('responde 409 si el usuario ya pertenece a la estación', async () => {
    Usuario.findOne.mockResolvedValue(fakeUser());
    Membresia.findOne.mockResolvedValue(fakeMembership('OPERARIO'));
    await expect(createMember(actor('ADMIN'), input)).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe('usuarioService.updateMember', () => {
  it('impide que un ADMIN modifique a un PROPIETARIO', async () => {
    Membresia.findOne.mockResolvedValue(fakeMembership('PROPIETARIO'));
    await expect(updateMember(actor('ADMIN'), TARGET_ID, { nombre: 'X' })).rejects.toMatchObject({ statusCode: 403 });
  });

  it.each([
    ['email', 'otro@kore.co'],
    ['password', 'nueva12345'],
    ['email', ''],
    ['password', null],
    ['password', undefined]
  ])('rechaza el campo %s antes de cualquier escritura', async (field, value) => {
    const membership = fakeMembership('OPERARIO');
    const user = fakeUser();
    Membresia.findOne.mockResolvedValue(membership);
    Usuario.findById.mockResolvedValue(user);
    Membresia.exists.mockResolvedValue(null);
    await expect(updateMember(actor('ADMIN'), TARGET_ID, {
      [field]: value, nombre: 'Cambiar', role: 'CONTADOR'
    })).rejects.toMatchObject({ statusCode: 403 });
    expect(user.save).not.toHaveBeenCalled();
    expect(membership.save).not.toHaveBeenCalled();
    expect(user.nombre).toBe('Luis');
    expect(membership.rol).toBe('OPERARIO');
    expect(Membresia.exists).not.toHaveBeenCalled();
  });

  it('impide que un ADMIN ascienda a alguien a PROPIETARIO', async () => {
    Membresia.findOne.mockResolvedValue(fakeMembership('OPERARIO'));
    Usuario.findById.mockResolvedValue(fakeUser());
    await expect(updateMember(actor('ADMIN'), TARGET_ID, { role: 'PROPIETARIO' })).rejects.toMatchObject({ statusCode: 403 });
  });

  it('actualiza nombre y rol dentro de la jerarquía permitida', async () => {
    const membership = fakeMembership('OPERARIO');
    const user = fakeUser();
    Membresia.findOne.mockResolvedValue(membership);
    Usuario.findById.mockResolvedValue(user);

    const result = await updateMember(actor('ADMIN'), TARGET_ID, { nombre: ' Luis P ', role: 'CONTADOR' });

    expect(membership.rol).toBe('CONTADOR');
    expect(membership.save).toHaveBeenCalled();
    expect(user.nombre).toBe('Luis P');
    expect(result.role).toBe('CONTADOR');
  });
});

describe('usuarioService.revokeMember', () => {
  it('revoca la membresía de la estación sin borrar la cuenta', async () => {
    const membership = fakeMembership('OPERARIO');
    Membresia.findOne.mockResolvedValue(membership);

    await revokeMember(actor('ADMIN'), TARGET_ID);

    expect(membership.estado).toBe('REVOKED');
    expect(membership.revocadaPor).toBe(ACTOR_ID);
    expect(membership.save).toHaveBeenCalled();
  });

  it('impide revocar el propio acceso', async () => {
    Membresia.findOne.mockResolvedValue(fakeMembership('PROPIETARIO', { usuario: ACTOR_ID }));
    await expect(revokeMember(actor('PROPIETARIO'), ACTOR_ID)).rejects.toMatchObject({ statusCode: 403 });
  });
});
