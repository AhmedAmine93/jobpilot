export const now = () => new Date().toISOString();
export const localDate = () => new Date().toLocaleDateString("en-CA");
export const datePlus = (d) => {
  let t = new Date();
  t.setDate(t.getDate() + d);
  return t.toLocaleDateString("en-CA");
};
