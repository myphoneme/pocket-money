import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from "recharts";
import { useAnalytics } from "../../hooks/useAnalytics";
import { getCategoryColor } from "../../utils/categories";
import { formatCurrency } from "../../utils/format";
import { Card, CardHeader, CardTitle } from "../ui/Card";
import { Spinner } from "../ui/Spinner";

export function QuickStats() {
  const { data, isLoading } = useAnalytics();

  if (isLoading) {
    return (
      <Card>
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      </Card>
    );
  }

  const categories = data?.categories || [];

  if (categories.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Spending by Category</CardTitle>
        </CardHeader>
        <p className="py-8 text-center text-sm text-gray-500">
          No spending data yet
        </p>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Spending by Category</CardTitle>
      </CardHeader>
      <ResponsiveContainer width="100%" height={280}>
        <PieChart>
          <Pie
            data={categories}
            cx="50%"
            cy="50%"
            innerRadius={60}
            outerRadius={100}
            dataKey="total"
            nameKey="category"
          >
            {categories.map((entry) => (
              <Cell
                key={entry.category}
                fill={getCategoryColor(entry.category)}
              />
            ))}
          </Pie>
          <Tooltip
            formatter={(value: number) => formatCurrency(value)}
          />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </Card>
  );
}
