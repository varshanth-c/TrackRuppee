import { useState, useMemo } from "react";
import {
  format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear,
  subWeeks, subMonths, subYears, subDays, parseISO, differenceInCalendarDays
} from "date-fns";
import { DateRange } from "react-day-picker";
import { useIsMobile } from "@/hooks/use-mobile";

// UI Components and Icons
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { Sigma, Landmark, Wallet, TrendingUp, TrendingDown, Loader2, ArrowUpRight, ArrowDownRight, CalendarIcon } from "lucide-react";

// Recharts for charts
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell } from "recharts";

// Custom Hooks and Types
import { useLanguage } from "@/contexts/LanguageContext";
import { useGetTransactions, Transaction } from "@/hooks/useTransactions";

type PeriodOption = "week" | "month" | "year" | "custom";

const PERIOD_STORAGE_KEY = "dashboard-time-period";
const CUSTOM_RANGE_STORAGE_KEY = "dashboard-custom-range";

// ✨ Helper function to format numbers into the Indian numbering system (Lakh, Crore)
const formatIndianCurrency = (num: number): string => {
  if (typeof num !== 'number' || isNaN(num)) {
    return '₹0';
  }

  const sign = num < 0 ? '-' : '';
  const absNum = Math.abs(num);
  let formattedNum;

  if (absNum >= 10000000) { // 1 Crore and above
    formattedNum = (absNum / 10000000).toFixed(2) + ' Cr';
  } else if (absNum >= 100000) { // 1 Lakh and above
    formattedNum = (absNum / 100000).toFixed(2) + ' L';
  } else if (absNum >= 1000) { // 1 Thousand and above
    formattedNum = (absNum / 1000).toFixed(1) + ' K';
  } else {
    formattedNum = absNum.toFixed(0);
  }

  formattedNum = formattedNum.replace(/\.00?(?=\s[A-Za-z]|$)/, '');

  return `${sign}₹${formattedNum}`;
};

function loadPersistedPeriod(): PeriodOption {
  const saved = localStorage.getItem(PERIOD_STORAGE_KEY);
  if (saved === "week" || saved === "month" || saved === "year" || saved === "custom") return saved;
  return "month";
}

function loadPersistedRange(): DateRange | undefined {
  try {
    const saved = localStorage.getItem(CUSTOM_RANGE_STORAGE_KEY);
    if (!saved) return undefined;
    const parsed = JSON.parse(saved);
    if (!parsed.from) return undefined;
    return { from: parseISO(parsed.from), to: parsed.to ? parseISO(parsed.to) : undefined };
  } catch {
    return undefined;
  }
}

// --- Main Dashboard Component ---
export default function SmartDashboard() {
  const { t } = useLanguage();
  const isMobile = useIsMobile();

  const [timePeriod, setTimePeriod] = useState<PeriodOption>(loadPersistedPeriod);
  const [customRange, setCustomRange] = useState<DateRange | undefined>(loadPersistedRange);
  const { data: transactions, isLoading } = useGetTransactions();

  const handlePresetChange = (value: PeriodOption) => {
    if (!value) return;
    setTimePeriod(value);
    localStorage.setItem(PERIOD_STORAGE_KEY, value);
  };

  const handleCustomRangeSelect = (range: DateRange | undefined) => {
    setCustomRange(range);
    if (range?.from && range?.to) {
      setTimePeriod("custom");
      localStorage.setItem(PERIOD_STORAGE_KEY, "custom");
      localStorage.setItem(
        CUSTOM_RANGE_STORAGE_KEY,
        JSON.stringify({ from: range.from.toISOString(), to: range.to.toISOString() })
      );
    }
  };

  const dashboardData = useMemo(() => {
    if (!transactions) return null;

    const now = new Date();
    let currentPeriod = { start: now, end: now };
    let previousPeriod = { start: now, end: now };
    let periodLabel = t(timePeriod);

    if (timePeriod === "week") {
      currentPeriod = { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) };
      previousPeriod = { start: startOfWeek(subWeeks(now, 1)), end: endOfWeek(subWeeks(now, 1)) };
    } else if (timePeriod === "month") {
      currentPeriod = { start: startOfMonth(now), end: endOfMonth(now) };
      previousPeriod = { start: startOfMonth(subMonths(now, 1)), end: endOfMonth(subMonths(now, 1)) };
    } else if (timePeriod === "year") {
      currentPeriod = { start: startOfYear(now), end: endOfYear(now) };
      previousPeriod = { start: startOfYear(subYears(now, 1)), end: endOfYear(subYears(now, 1)) };
    } else if (timePeriod === "custom" && customRange?.from && customRange?.to) {
      currentPeriod = { start: customRange.from, end: customRange.to };
      const spanDays = differenceInCalendarDays(customRange.to, customRange.from) + 1;
      const prevEnd = subDays(customRange.from, 1);
      const prevStart = subDays(prevEnd, spanDays - 1);
      previousPeriod = { start: prevStart, end: prevEnd };
      periodLabel = `${format(customRange.from, 'MMM d, yyyy')} – ${format(customRange.to, 'MMM d, yyyy')}`;
    } else if (timePeriod === "custom") {
      // Custom selected but no complete range yet — fall back to month so the page isn't empty.
      currentPeriod = { start: startOfMonth(now), end: endOfMonth(now) };
      previousPeriod = { start: startOfMonth(subMonths(now, 1)), end: endOfMonth(subMonths(now, 1)) };
    }

    const currentTx = transactions.filter(tx => {
      const txDate = parseISO(tx.date as string);
      return txDate >= currentPeriod.start && txDate <= currentPeriod.end;
    });
    const previousTx = transactions.filter(tx => {
      const txDate = parseISO(tx.date as string);
      return txDate >= previousPeriod.start && txDate <= previousPeriod.end;
    });

    const calculateStats = (txs: Transaction[]) => {
      const income = txs.filter(t => t.type === 'income').reduce((sum, item) => sum + parseFloat(item.amount as string), 0);
      const expense = txs.filter(t => t.type === 'expense').reduce((sum, item) => sum + parseFloat(item.amount as string), 0);
      const investment = txs.filter(t => t.type === 'investment').reduce((sum, item) => sum + parseFloat(item.amount as string), 0);
      const revenue = income - expense;
      const netSavings = revenue - investment;
      return { income, expense, investment, revenue, netSavings };
    };

    const currentStats = calculateStats(currentTx);
    const previousStats = calculateStats(previousTx);

    const getChange = (current: number, previous: number) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      if (current === previous) return 0;
      return ((current - previous) / Math.abs(previous)) * 100;
    };

    // Pick a sensible grouping granularity based on the actual span, not
    // just which preset was chosen — a 3-day custom range grouped by
    // month would collapse into a single useless point.
    const spanDays = differenceInCalendarDays(currentPeriod.end, currentPeriod.start) + 1;
    const groupFormat = spanDays > 120 ? 'MMM' : 'MMM d';
    const groupedData = currentTx.reduce((acc, tx) => {
      const key = format(parseISO(tx.date as string), groupFormat);
      if (!acc[key]) acc[key] = { name: key, income: 0, expense: 0 };
      const amount = parseFloat(tx.amount as string);
      if (tx.type === 'income') acc[key].income += amount;
      if (tx.type === 'expense') acc[key].expense += amount;
      return acc;
    }, {} as Record<string, {name: string; income: number; expense: number}>);

    const chartData = Object.values(groupedData).sort((a, b) => new Date(a.name).getTime() - new Date(b.name).getTime());

    // Category breakdown (expenses only) for this period, top 5 + "Other" —
    // a quick "where did my money go" view without leaving the dashboard.
    const categoryTotals = currentTx
      .filter(tx => tx.type === 'expense')
      .reduce((acc, tx) => {
        const cat = tx.category || 'Uncategorized';
        acc[cat] = (acc[cat] || 0) + parseFloat(tx.amount as string);
        return acc;
      }, {} as Record<string, number>);

    const sortedCategories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
    const topCategories = sortedCategories.slice(0, 5);
    const otherTotal = sortedCategories.slice(5).reduce((sum, [, v]) => sum + v, 0);
    const categoryChartData = [
      ...topCategories.map(([name, value]) => ({ name, value })),
      ...(otherTotal > 0 ? [{ name: 'Other', value: otherTotal }] : []),
    ];

    return {
      periodLabel,
      stats: {
        revenue: { value: currentStats.revenue, change: getChange(currentStats.revenue, previousStats.revenue) },
        netSavings: { value: currentStats.netSavings, change: getChange(currentStats.netSavings, previousStats.netSavings) },
        investment: { value: currentStats.investment, change: getChange(currentStats.investment, previousStats.investment) },
        income: { value: currentStats.income, change: getChange(currentStats.income, previousStats.income) }
      },
      chartData,
      categoryChartData,
      recentTransactions: currentTx.sort((a,b) => parseISO(b.date as string).getTime() - parseISO(a.date as string).getTime()).slice(0, 5)
    };
  }, [transactions, timePeriod, customRange, t]);

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">{t("dashboard")}</h1>
          <p className="text-muted-foreground">
            {t("your financial overview for")} {dashboardData?.periodLabel ?? t(timePeriod)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup type="single" value={timePeriod === "custom" ? undefined : timePeriod} onValueChange={handlePresetChange} aria-label="Select Time Period">
            <ToggleGroupItem value="week" aria-label="This Week">{t('week')}</ToggleGroupItem>
            <ToggleGroupItem value="month" aria-label="This Month">{t('month')}</ToggleGroupItem>
            <ToggleGroupItem value="year" aria-label="This Year">{t('year')}</ToggleGroupItem>
          </ToggleGroup>

          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant={timePeriod === "custom" ? "default" : "outline"}
                size="sm"
                className="gap-2"
              >
                <CalendarIcon className="w-4 h-4" />
                {timePeriod === "custom" && customRange?.from && customRange?.to
                  ? `${format(customRange.from, 'MMM d')} – ${format(customRange.to, 'MMM d')}`
                  : "Custom Range"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                mode="range"
                selected={customRange}
                onSelect={handleCustomRangeSelect}
                numberOfMonths={isMobile ? 1 : 2}
                defaultMonth={customRange?.from}
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {dashboardData ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            <StatCard title="Revenue" value={dashboardData.stats.revenue.value} change={dashboardData.stats.revenue.change} icon={Sigma} />
            <StatCard title="Net Savings" value={dashboardData.stats.netSavings.value} change={dashboardData.stats.netSavings.change} icon={Landmark} />
            <StatCard title="Investment" value={dashboardData.stats.investment.value} change={dashboardData.stats.investment.change} icon={Wallet} isSubtle />
            <StatCard title="Total Income" value={dashboardData.stats.income.value} change={dashboardData.stats.income.change} icon={TrendingUp} isSubtle />
          </div>

          <div className="grid gap-4 md:gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Performance Trend</CardTitle>
                <CardDescription>Income vs. Expense for {dashboardData.periodLabel}.</CardDescription>
              </CardHeader>
              <CardContent className="pl-2">
                <ResponsiveContainer width="100%" height={320}>
                  <AreaChart data={dashboardData.chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorExpense" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="colorIncome" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--chart-2))" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="hsl(var(--chart-2))" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} tickCount={isMobile ? 5 : undefined} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `₹${new Intl.NumberFormat('en-IN', { notation: 'compact', compactDisplay: 'short' }).format(value)}`} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend />
                    <Area type="monotone" name="Income" dataKey="income" stroke="hsl(var(--chart-2))" fill="url(#colorIncome)" strokeWidth={2} />
                    <Area type="monotone" name="Expense" dataKey="expense" stroke="hsl(var(--chart-1))" fill="url(#colorExpense)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Top Spending Categories</CardTitle>
                <CardDescription>Where your money went this period.</CardDescription>
              </CardHeader>
              <CardContent>
                {dashboardData.categoryChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={dashboardData.categoryChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={80}
                        paddingAngle={4}
                      >
                        {dashboardData.categoryChartData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={`hsl(var(--chart-${(index % 5) + 1}))`} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: number) => formatIndianCurrency(value)} />
                      <Legend iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-[280px] text-sm text-muted-foreground">
                    No expenses in this period.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Recent Transactions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {dashboardData.recentTransactions.length > 0 ? dashboardData.recentTransactions.map(tx => (
                  <TransactionRow key={tx.id} transaction={tx} />
                )) : (
                  <p className="text-muted-foreground text-center py-4">No transactions in this period.</p>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card className="flex items-center justify-center h-64"><p className="text-muted-foreground">Add transactions to see your dashboard.</p></Card>
      )}
    </div>
  );
}


// --- Helper and Custom Components ---

function StatCard({ title, value, change, icon: Icon, isSubtle = false }: { title: string; value: number; change: number; icon: React.ElementType, isSubtle?: boolean }) {
  const isPositive = change >= 0;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className={`text-sm font-medium ${isSubtle ? 'text-muted-foreground' : ''}`}>{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{formatIndianCurrency(value)}</div>
        {isFinite(change) && (
          <p className={`text-xs ${isPositive ? 'text-blue-500' : 'text-red-500'} flex items-center`}>
            {isPositive ? <TrendingUp className="w-3 h-3 mr-1" /> : <TrendingDown className="w-3 h-3 mr-1" />}
            {isPositive ? '+' : ''}{change.toFixed(1)}% vs last period
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function TransactionRow({ transaction: tx }: { transaction: Transaction }) {
  const isIncome = tx.type === 'income';
  const color = isIncome ? 'text-blue-500' : tx.type === 'expense' ? 'text-red-500' : 'text-slate-500';
  const bgColor = isIncome ? 'bg-blue-500/10' : tx.type === 'expense' ? 'bg-red-500/10' : 'bg-slate-500/10';
  const Icon = tx.type === 'expense' ? ArrowDownRight : ArrowUpRight;
  const amount = parseFloat(tx.amount as string);

  return (
    <div className="flex items-center gap-4">
      <div className={`p-2 rounded-full ${bgColor} hidden sm:flex`}><Icon className={`w-5 h-5 ${color}`} /></div>
      <div className="flex-grow"><p className="font-semibold">{tx.description}</p><p className="text-sm text-muted-foreground">{tx.category}</p></div>
      <div className="text-right flex-shrink-0">
        <p className={`font-bold ${color}`}>{isIncome ? '+' : '-'}{new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount)}</p>
        <p className="text-sm text-muted-foreground">{format(parseISO(tx.date as string), 'MMM d')}</p>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-9 w-32" />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-4 rounded-full" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-7 w-24 mb-2" />
              <Skeleton className="h-3 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <Skeleton className="h-5 w-36 mb-2" />
            <Skeleton className="h-4 w-48" />
          </CardHeader>
          <CardContent><Skeleton className="h-[280px] w-full" /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-40 mb-2" />
            <Skeleton className="h-4 w-32" />
          </CardHeader>
          <CardContent><Skeleton className="h-[280px] w-full rounded-full" /></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><Skeleton className="h-5 w-40" /></CardHeader>
        <CardContent className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4">
              <Skeleton className="h-9 w-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-1/5" />
              </div>
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function CustomTooltip({ active, payload, label }: any) {
    if (active && payload && payload.length) {
        return (
            <div className="p-4 bg-background border rounded-lg shadow-lg">
                <p className="font-bold text-lg mb-2">{label}</p>
                {payload.map((pld: any) => (
                    <div key={pld.dataKey} className="flex items-center justify-between">
                        <div className="flex items-center">
                            <div className="w-2.5 h-2.5 rounded-full mr-2" style={{ backgroundColor: pld.stroke }}></div>
                            <p className="text-sm text-muted-foreground">{pld.name}:</p>
                        </div>
                        <p className="font-semibold ml-4">{new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(pld.value)}</p>
                    </div>
                ))}
            </div>
        );
    }
    return null;
}