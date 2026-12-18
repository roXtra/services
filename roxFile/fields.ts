import { IFieldContentMap } from "@roxtra/processhub-sdk/lib/data/ifieldcontentmap.js";

export function requireField(fields: IFieldContentMap | undefined, name: string) {
  const field = fields && Object.hasOwn(fields, name) ? Reflect.get(fields, name) : undefined;
  if (!field) throw new Error(`Process field "${name}" is missing.`);
  return field;
}
