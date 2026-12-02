import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button, Group, Text } from '@mantine/core'
import { useData } from '../data/session'
import { useMonthAttendance } from '../data/useMonthAttendance'
import type { DayRow } from '../data/attendanceDays'
import { leaveKindShort, reportSummaryLine, type DailyReport } from '../data/models'
import { dayStatusLabel } from '../core/attendance'
import { dateFromDayKey, dayKey, durationLabel, monthLabel, shortDayLabelFromKey, timeLabel, weekday } from '../core/workCalendar'
import { Loading } from '../ui/common'
import { printPDF, useDocumentTitle } from '../ui/print'
import './print.css'

const v = (m: number | null | undefined) => (m === null || m === undefined ? '' : durationLabel(m))
const slashDate = (d: Date) => dayKey(d).replaceAll('-', '/')

/** 従業員ごとの月の勤務表（A4 縦）。ブラウザの印刷から PDF に保存・共有する */
export function AttendancePrintPage() {
  const { uid: userId = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { currentMonth, userName, holidayOn, period, issuer, today } = useData()
  const month = params.get('month') ?? currentMonth
  const { users, loading } = useMonthAttendance(month, userId)
  const data = users.get(userId)
  const name = userName(userId)
  const range = period.dateRange(month)

  useDocumentTitle(`勤務表_${monthLabel(month)}_${name}`)

  if (loading) return <Loading />
  if (!data) return <Text p="xl">勤怠が見つかりません</Text>

  const t = data.totals
  const hasOverride = data.rows.some((r) => r.breakOverride !== null && r.summary.status === 'finished')

  return (
    <div className="print-root">
      <Group className="print-toolbar" justify="space-between" p="sm">
        <Button variant="default" onClick={() => navigate(`/attendance/${userId}?month=${month}`)}>
          戻る
        </Button>
        <Text size="sm" c="dimmed">
          「印刷・PDF」から「PDF として保存」や共有ができます
        </Text>
        <Button onClick={printPDF}>印刷・PDF</Button>
      </Group>
      <div className="sheet att-sheet">
        <header className="att-head">
          <div>
            <h1>勤務表</h1>
            <div className="att-month">
              {monthLabel(month)}分
              {range && (
                <span>
                  （{slashDate(range.start)}〜{slashDate(range.end)}）
                </span>
              )}
            </div>
          </div>
          <div className="att-meta">
            <div className="att-name">{name}</div>
            {issuer.companyName && <div>{issuer.companyName}</div>}
            <div>出力日 {today.replaceAll('-', '/')}</div>
          </div>
        </header>

        <table className="att-totals">
          <tbody>
            <tr>
              <th>出勤日数</th>
              <th>合計実働</th>
              <th>時間外</th>
              <th>有給</th>
              <th>特別休暇</th>
              <th>欠勤</th>
              <th>退勤漏れ</th>
            </tr>
            <tr>
              <td>{t.workDays}日</td>
              <td>{durationLabel(t.workMinutes)}</td>
              <td>{durationLabel(t.overtimeMinutes)}</td>
              <td>{t.paidLeaveDays}日</td>
              <td>{t.specialLeaveDays}日</td>
              <td>{t.absenceDays}日</td>
              <td>{t.missingPunchDays}日</td>
            </tr>
          </tbody>
        </table>

        <table className="att-days">
          <thead>
            <tr>
              <th className="date">日付</th>
              <th>出勤</th>
              <th>退勤</th>
              <th>拘束</th>
              <th>中抜け</th>
              <th>休憩</th>
              <th>実働</th>
              <th>時間外</th>
              <th className="status">状態</th>
              <th className="memo">備考</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <DayLine key={r.workDate} row={r} report={data.reportsByDate.get(r.workDate)} holiday={holidayOn(r.workDate)?.name ?? null} />
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={6}>合計</th>
              <td className="num">{durationLabel(t.workMinutes)}</td>
              <td className="num">{durationLabel(t.overtimeMinutes)}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
        <p className="att-note">
          時間は「時:分」。{hasOverride && '休憩の「*」は「休憩を取れなかった」の承認（または管理者の修正）で決めた休憩です。'}
          備考は日報の内容の一部です。
        </p>
      </div>
    </div>
  )
}

function DayLine({ row: r, report, holiday }: { row: DayRow; report: DailyReport | undefined; holiday: string | null }) {
  const s = r.summary
  const w = weekday(dateFromDayKey(r.workDate)!)
  const dayClass = w === 1 || holiday ? 'sun' : w === 7 ? 'sat' : undefined
  const leaves = r.leaves.map((l) => `${leaveKindShort[l.kind]}${l.status === 'pending' ? '（申請中）' : ''}`)
  const status = s.status === 'off' ? (leaves.length ? '' : (holiday ?? '')) : dayStatusLabel[s.status] + (s.sessions.length > 1 ? `（${s.sessions.length}回）` : '')
  const marks = [r.flags.corrected && '修正済み', r.flags.pendingCorrection && '修正申請中'].filter(Boolean)
  const memo = [marks.length ? `［${marks.join('・')}］` : '', report ? `${report.status === 'draft' ? '（下書き）' : ''}${reportSummaryLine(report)}` : ''].join('')
  return (
    <tr className={s.status === 'off' ? 'off' : undefined}>
      <td className={`date ${dayClass ?? ''}`}>{shortDayLabelFromKey(r.workDate)}</td>
      <td className="num">{s.firstIn ? timeLabel(s.firstIn) : ''}</td>
      <td className="num">{s.lastOut ? timeLabel(s.lastOut) : ''}</td>
      <td className="num">{v(s.spanMinutes)}</td>
      <td className="num">{v(s.gapMinutes)}</td>
      <td className="num">
        {v(s.deductedBreakMinutes)}
        {r.breakOverride !== null && s.status === 'finished' ? '*' : ''}
      </td>
      <td className="num strong">{v(s.workMinutes)}</td>
      <td className="num">{s.overtimeMinutes ? durationLabel(s.overtimeMinutes) : ''}</td>
      <td className={`status ${s.status === 'missingPunch' ? 'alert' : ''}`}>{[status, ...leaves].filter(Boolean).join('・')}</td>
      <td className="memo">{memo}</td>
    </tr>
  )
}
