import { FactusClient } from '../packages/factus-sdk/dist/esm/index.js';
const e = process.env;
const credentials = {
  clientId: e.FACTUS_CLIENT_ID,
  clientSecret: e.FACTUS_CLIENT_SECRET,
  username: e.FACTUS_USERNAME,
  password: e.FACTUS_PASSWORD,
};
if (!Object.values(credentials).every(Boolean)) {
  console.log('Omitida la prueba real por falta de credenciales.');
} else {
  const client = new FactusClient(credentials);
  const ranges = client.numberingRanges;
  const first = await ranges.list();
  console.log('Listado válido:', first.data.length);
  if (first.data.length) {
    const { id } = first.data[0];
    const detail = await ranges.findById(id);
    const filtered = await ranges.list({ id });
    if (
      detail.data.id !== id ||
      filtered.data.length !== 1 ||
      filtered.data[0].id !== id
    )
      throw Error('Filtro por ID inconsistente.');
    console.log('Detalle y filtro por ID verificados.');
  } else console.log('Detalle pendiente: listado vacío.');
  if ((await ranges.list({ page: 2 })).pagination.current_page !== 2)
    throw Error('Página inesperada.');
  console.log(
    'Página 2 verificada. Rangos DIAN:',
    (await ranges.listDian()).length,
  );
}
