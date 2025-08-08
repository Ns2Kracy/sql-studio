import "react-data-grid/lib/styles.css";

import {
  HardDrive,
  DatabaseZap,
  TableProperties,
  Table as TableIcon,
} from "lucide-react";
import { z } from "zod";
import { DataGrid, textEditor } from "react-data-grid";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { CodeBlock, irBlack as CodeDarkTheme } from "react-code-blocks";

import { cn } from "@/lib/utils";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useTheme } from "@/provider/theme.provider";
import { fetchQuery, fetchTable, fetchTableData, fetchTables } from "@/api";
import { InfoCard, InfoCardProps } from "@/components/info-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/tables")({
  component: Tables,
  loader: () => fetchTables(),
  pendingComponent: TablesSkeleton,
  validateSearch: z.object({ table: z.string().optional() }),
});

function Tables() {
  const data = Route.useLoaderData();
  const { table } = Route.useSearch();

  if (data.tables.length === 0)
    return (
      <Card>
        <CardHeader className="flex items-center">
          <TableIcon className="mb-4 h-12 w-12 text-muted-foreground" />
          <CardTitle>No Tables Found</CardTitle>
          <CardDescription>The database has no tables.</CardDescription>
        </CardHeader>
      </Card>
    );

  const tab = table
    ? data.tables.findIndex(({ name }) => name === table).toString()
    : "0";

  return (
    <Tabs defaultValue={tab}>
      <TabsList>
        {data.tables.map((n, i) => (
          <TabsTrigger key={i} value={i.toString()}>
            <Link to="/tables" search={{ table: n.name }}>
              {n.name} [{n.count.toLocaleString()}]
            </Link>
          </TabsTrigger>
        ))}
      </TabsList>
      {data.tables.map(({ name }, i) => (
        <TabsContent key={i} value={i.toString()} className="py-4">
          <Table name={name} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

function TablesSkeleton() {
  return <Skeleton className="w-[70vw] h-[30px]" />;
}

type Props = {
  name: string;
};
function Table({ name }: Props) {
  const currentTheme = useTheme();
  const { data } = useQuery({
    queryKey: ["tables", name],
    queryFn: () => fetchTable(name),
  });

  if (!data) return <TableSkeleton />;

  const cards: InfoCardProps[] = [
    {
      title: "ROW COUNT",
      value: data.row_count.toLocaleString(),
      description: "The number of rows in the table.",
      icon: TableIcon,
    },
    {
      title: "INDEXES",
      value: data.index_count.toLocaleString(),
      description: "The number of indexes in the table.",
      icon: DatabaseZap,
    },
    {
      title: "COLUMNS",
      value: data.column_count.toLocaleString(),
      description: "The number of columns in the table.",
      icon: TableProperties,
    },
    {
      title: "TABLE SIZE",
      value: data.table_size,
      description: "The size of the table on disk.",
      icon: HardDrive,
    },
  ];

  return (
    <div className="flex flex-1 flex-col gap-4 md:gap-8">
      <h2 className="px-2 text-foreground scroll-m-20 border-b pb-2 text-3xl font-semibold tracking-tight first:mt-0">
        {data.name}
      </h2>

      <div className="grid gap-4 md:grid-cols-2 md:gap-8 lg:grid-cols-4">
        {cards.map((card, i) => (
          <InfoCard
            key={i}
            title={card.title}
            value={card.value}
            description={card.description}
            icon={card.icon}
          />
        ))}
      </div>

      {data.sql && (
        <Card className="font-mono text-sm">
          <CodeBlock
            text={data.sql}
            language="sql"
            theme={currentTheme === "dark" ? CodeDarkTheme : undefined}
            showLineNumbers={false}
            customStyle={{
              FontFace: "JetBrains Mono",
              padding: "10px",
              backgroundColor: currentTheme === "dark" ? "#091813" : "#f5faf9",
              borderRadius: "10px",
            }}
          />
        </Card>
      )}

      <Card className="p-2">
        <TableData name={data.name} />
      </Card>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-4 md:gap-8">
      <div className="flex flex-col gap-2">
        <Skeleton className="w-[50vw] h-[50px]" />
        <span className="border-b" />
      </div>

      <div className="grid gap-4 md:grid-cols-2 md:gap-8 lg:grid-cols-4">
        <Skeleton className="h-[100px]" />
        <Skeleton className="h-[100px]" />
        <Skeleton className="h-[100px]" />
        <Skeleton className="h-[100px]" />
      </div>

      <Skeleton className="h-[400px]" />
      <Skeleton className="h-[400px]" />
    </div>
  );
}

function isAtBottom({ currentTarget }: React.UIEvent<HTMLDivElement>): boolean {
  return (
    currentTarget.scrollTop + 10 >=
    currentTarget.scrollHeight - currentTarget.clientHeight
  );
}

type TableDataProps = {
  name: string;
};
type RowRecord = Record<string, unknown>;
type ChangeData = { indexes?: number[]; column?: { key: string } };

function getVal(row: RowRecord, key: string): unknown {
  return row[key];
}

function isSafeIdentifier(id: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(id);
}

function formatIdentifier(id: string): string {
  return isSafeIdentifier(id) ? id : "";
}

function TableData({ name }: TableDataProps) {
  const currentTheme = useTheme();
  const { isLoading, data, fetchNextPage, hasNextPage } = useInfiniteQuery({
    queryKey: ["tables", "data", name],
    queryFn: ({ pageParam }) => fetchTableData(name, pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _, lastPageParams) => {
      if (lastPage.rows.length === 0) return undefined;
      return lastPageParams + 1;
    },
  });

  const columns = useMemo(
    () =>
      data
        ? data.pages[0].columns.map((col) => ({
          key: col,
          name: col,
          editable: true,
          renderEditCell: textEditor,
        }))
        : [],
    [data],
  );

  const initialRows = useMemo(() => {
    if (!data) return [] as RowRecord[];
    const grouped = data.pages.map((page) =>
      page.rows.map((row) =>
        row.reduce((acc, curr, i) => {
          acc[page.columns[i]] = curr;
          return acc;
        }, {} as RowRecord),
      ),
    ) as RowRecord[][];
    return ([] as RowRecord[]).concat(...grouped);
  }, [data]);

  const [rows, setRows] = useState<RowRecord[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  const { mutate } = useMutation({
    mutationFn: (sql: string) => fetchQuery(sql),
  });

  if (!data) return <Skeleton className="h-[400px]" />;

  function handleScroll(event: React.UIEvent<HTMLDivElement>) {
    if (isLoading || !isAtBottom(event) || !hasNextPage) return;
    fetchNextPage();
  }

  function toSqlLiteral(value: unknown): string {
    if (value === null || value === undefined) return "NULL";
    if (typeof value === "number") return String(value);
    if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
    // Fallback stringify for objects/strings; simple SQL single-quote escaping
    const s = typeof value === "string" ? value : JSON.stringify(value);
    return `'${s.replace(/'/g, "''")}'`;
  }

  function handleRowsChange(newRows: RowRecord[], dataChange?: ChangeData) {
    setRows(newRows);
    const rowIndex: number | undefined = dataChange?.indexes?.[0];
    const colKey: string | undefined = dataChange?.column?.key;
    if (rowIndex === undefined || !colKey) return;
    const oldRow: RowRecord = rows[rowIndex] ?? {};
    const newRow: RowRecord = newRows[rowIndex] ?? {};
    if (getVal(oldRow, colKey) === getVal(newRow, colKey)) return;

    const idCol = (columns.find((c) => c.key === "id")?.key ?? columns[0]?.key) as
      | string
      | undefined;
    if (!idCol) return;
    const whereVal = getVal(oldRow, idCol);
    const setVal = getVal(newRow, colKey);
    const tableIdent = formatIdentifier(name);
    const colIdent = formatIdentifier(colKey);
    const idIdent = formatIdentifier(idCol);
    if (!tableIdent || !colIdent || !idIdent) return;
    const sql = `UPDATE ${tableIdent} SET ${colIdent} = ${toSqlLiteral(setVal)} WHERE ${idIdent} = ${toSqlLiteral(whereVal)};`;
    mutate(sql);
  }

  return (
    <DataGrid<RowRecord>
      rows={rows}
      columns={columns}
      onRowsChange={handleRowsChange}
      onScroll={handleScroll}
      rowKeyGetter={(row) => String(getVal(row, (columns.find((c) => c.key === "id")?.key as string) ?? (columns[0]?.key as string) ?? "id"))}
      defaultColumnOptions={{ resizable: true }}
      className={cn(currentTheme === "light" ? "rdg-light" : "rdg-dark")}
    />
  );
}
