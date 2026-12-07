import type { Meta, StoryObj } from '@storybook/react';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/shared/components/data-display/data-table';
import { Badge } from '@/shared/components/ui/badge';

interface SampleRow {
  id: number;
  name: string;
  role: string;
  active: boolean;
}

const columns: Array<ColumnDef<SampleRow, unknown>> = [
  { id: 'name', header: 'Name', accessorKey: 'name', enableSorting: true },
  { id: 'role', header: 'Role', accessorKey: 'role' },
  {
    id: 'active',
    header: 'Status',
    cell: ({ row }) => (
      <Badge variant={row.original.active ? 'success' : 'secondary'}>
        {row.original.active ? 'Active' : 'Inactive'}
      </Badge>
    ),
  },
];

const meta: Meta<typeof DataTable<SampleRow>> = {
  title: 'DataDisplay/DataTable',
  component: DataTable,
  args: {
    columns,
    data: [
      { id: 1, name: 'Alice Smith', role: 'ADMIN', active: true },
      { id: 2, name: 'Bob Jones', role: 'MANAGER', active: false },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof DataTable<SampleRow>>;

export const Default: Story = {};
export const Loading: Story = { args: { isLoading: true } };
export const Empty: Story = { args: { data: [] } };
