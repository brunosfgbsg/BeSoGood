const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)
export const Previous = () => <Icon d="M15 5l-7 7 7 7" />
export const Next = () => <Icon d="M9 5l7 7-7 7" />
export const Check = () => <Icon d="M5 12.5l4.5 4.5L19 7.5" />
/** O visto das tarefas: só o contorno por concluir, cheio quando concluída. */
export const Tick = () => <Icon d="M3 12.8l3-3 3.6 3.6L18 5l3 3L9.6 19.4z" />
export const Plus = () => <Icon d="M12 5v14M5 12h14" />
export const Minus = () => <Icon d="M5 12h14" />
export const Trash = () => <Icon d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
export const Close = () => <Icon d="M6 6l12 12M18 6L6 18" />
export const Copy = () => <Icon d="M9 9h11v11H9zM5 15H4V4h11v1" />
export const Repeat = () => <Icon d="M17 3l3 3-3 3M4 11V9a3 3 0 013-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 01-3 3H4" />
export const Calendar = () => <Icon d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V8M15.5 3.5V8" />
/* Separadores: um dia, sete colunas e uma lista. */
export const DayIcon = () => <Icon d="M7 4.5h10a3 3 0 013 3v9a3 3 0 01-3 3H7a3 3 0 01-3-3v-9a3 3 0 013-3zM4 12h16M8 8.3h5M8 15.8h5" />
export const WeekIcon = () => <Icon d="M7 4.5h10a3 3 0 013 3v9a3 3 0 01-3 3H7a3 3 0 01-3-3v-9a3 3 0 013-3zM4 9h16M9.3 9v10.5M14.7 9v10.5" />
export const MonthIcon = () => <Icon d="M7 4.5h10a3 3 0 013 3v9a3 3 0 01-3 3H7a3 3 0 01-3-3v-9a3 3 0 013-3zM4 9h16M4 14.2h16M9.3 9v10.5M14.7 9v10.5" />
export const ListIcon = () => <Icon d="M3.5 6.5L5 8l3-3.2M3.5 16.5L5 18l3-3.2M12 6.8h8.5M12 16.8h8.5" />
export const Settings = () => (
  <Icon d="M4 7h9m5 0h2M4 17h2m5 0h9M15.5 4.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM8.5 14.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z" />
)
export const Search = () => <Icon d="M10.8 4a6.8 6.8 0 100 13.6 6.8 6.8 0 000-13.6zM15.8 15.8l4.4 4.4" />
export const Flag = () => <Icon d="M6 21V4h12l-3 4.5L18 13H6" />
/* Uma tabela com os títulos em cima e ao lado, e uma seta a trocá-los. */
export const Flip = () => <Icon d="M4 4h.01M9 4h11M4 9v11M10.5 18.5h3a5 5 0 005-5v-3M13 16l-2.5 2.5L13 21M16 13l2.5-2.5L21 13" />
const EYE = 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 100 6 3 3 0 000-6z'
export const Eye = () => <Icon d={EYE} />
export const EyeOff = () => <Icon d="M9.9 5.8A9 9 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 01-2.6 3.3M6.3 7.3A15.5 15.5 0 002.5 12S6 18.5 12 18.5a9 9 0 004.4-1.2M9.9 9.9a3 3 0 004.2 4.2M4 4l16 16" />
export const Refresh = () => <Icon d="M19.5 12a7.5 7.5 0 11-2.2-5.3L19.5 9M19.5 4v5h-5" />
