import { CreatePackSheet, type CreatePackSheetProps } from './create/CreatePackSheet';

export type NewPackDialogProps = CreatePackSheetProps;

export function NewPackDialog(props: NewPackDialogProps) {
  return <CreatePackSheet {...props} />;
}
