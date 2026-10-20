jest.mock('../src/models/membresia', () => {
  const actual = jest.requireActual('../src/models/membresia');
  return { ...actual, Membresia: { findOne: jest.fn(), find: jest.fn() } };
});
jest.mock('../src/models/estacion', () => {
  const actual = jest.requireActual('../src/models/estacion');
  return { ...actual, Estacion: { findOne: jest.fn() } };
});
jest.mock('../src/models/organizacion', () => {
  const actual = jest.requireActual('../src/models/organizacion');
  return { ...actual, Organizacion: { exists: jest.fn() } };
});

const { Membresia } = require('../src/models/membresia');
const { Estacion } = require('../src/models/estacion');
const { Organizacion } = require('../src/models/organizacion');
const { resolveMembership, listActiveMemberships } = require('../src/services/membershipService');

const USER_ID = '64a000000000000000000001';
const STATION_A = '64b00000000000000000000a';
const STATION_B = '64b00000000000000000000b';
const ORG_1 = '64c000000000000000000001';
const ORG_2 = '64c000000000000000000002';

const lean = (value) => ({ lean: jest.fn().mockResolvedValue(value) });
const membership = (estacion, rol = 'ADMIN', organizacion = ORG_1) => ({ _id: `m-${estacion}`, usuario: USER_ID, estacion, organizacion, rol, estado: 'ACTIVE' });

beforeEach(() => {
  jest.clearAllMocks();
  Estacion.findOne.mockImplementation(({ _id }) => lean({ _id, nombre: `Estación ${_id}`, organizacion: ORG_1, estado: 'ACTIVE' }));
  Organizacion.exists.mockResolvedValue({ _id: ORG_1 });
});

describe('membershipService.resolveMembership', () => {
  it('filtra por usuario, estación solicitada y estado ACTIVE', async () => {
    Membresia.findOne.mockReturnValue(lean(membership(STATION_A)));

    const context = await resolveMembership(USER_ID, STATION_A);

    expect(Membresia.findOne).toHaveBeenCalledWith({ usuario: USER_ID, estacion: STATION_A, estado: 'ACTIVE' });
    expect(context).toEqual({ membershipId: `m-${STATION_A}`, stationId: STATION_A, stationName: `Estación ${STATION_A}`, organizationId: ORG_1, role: 'ADMIN' });
  });

  it('devuelve null si el usuario no pertenece a la estación solicitada', async () => {
    Membresia.findOne.mockReturnValue(lean(null));
    await expect(resolveMembership(USER_ID, STATION_B)).resolves.toBeNull();
  });

  it('rechaza un identificador de estación inválido con 400', async () => {
    await expect(resolveMembership(USER_ID, 'x; drop')).rejects.toMatchObject({ statusCode: 400 });
    expect(Membresia.findOne).not.toHaveBeenCalled();
  });

  it('usa la única membresía activa cuando no se indica estación', async () => {
    Membresia.find.mockReturnValue({ limit: () => lean([membership(STATION_A, 'OPERARIO')]) });
    await expect(resolveMembership(USER_ID)).resolves.toMatchObject({ stationId: STATION_A, role: 'OPERARIO' });
  });

  it('exige X-Station-Id cuando el usuario tiene varias membresías', async () => {
    Membresia.find.mockReturnValue({ limit: () => lean([membership(STATION_A), membership(STATION_B)]) });
    await expect(resolveMembership(USER_ID)).rejects.toMatchObject({ statusCode: 400 });
  });

  it('niega el acceso si la estación está inactiva', async () => {
    Membresia.findOne.mockReturnValue(lean(membership(STATION_A)));
    Estacion.findOne.mockReturnValue(lean(null));
    await expect(resolveMembership(USER_ID, STATION_A)).resolves.toBeNull();
  });

  it('niega el acceso si la organización está suspendida', async () => {
    Membresia.findOne.mockReturnValue(lean(membership(STATION_A)));
    Organizacion.exists.mockResolvedValue(null);
    await expect(resolveMembership(USER_ID, STATION_A)).resolves.toBeNull();
  });

  it('niega el acceso si la membresía apunta a otra organización que la estación', async () => {
    Membresia.findOne.mockReturnValue(lean(membership(STATION_A, 'ADMIN', ORG_2)));
    await expect(resolveMembership(USER_ID, STATION_A)).resolves.toBeNull();
  });
});

describe('membershipService.listActiveMemberships', () => {
  it('omite membresías de estaciones inactivas', async () => {
    Membresia.find.mockReturnValue(lean([membership(STATION_A), membership(STATION_B, 'CONTADOR')]));
    Estacion.findOne.mockImplementation(({ _id }) => lean(_id === STATION_B ? null : { _id, nombre: 'A', organizacion: ORG_1 }));

    const result = await listActiveMemberships(USER_ID);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ stationId: STATION_A, role: 'ADMIN' });
  });
});
