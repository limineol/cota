import { Dynamic, type JSX } from "@solidjs/web";
import {
  AppWindow as AppWindowNode,
  ArrowDown as ArrowDownNode,
  ArrowRight as ArrowRightNode,
  ArrowUpDown as ArrowUpDownNode,
  ArrowUp as ArrowUpNode,
  ArrowUpRight as ArrowUpRightNode,
  BookOpen as BookOpenNode,
  Box as BoxNode,
  Braces as BracesNode,
  Brain as BrainNode,
  Check as CheckNode,
  ChevronDown as ChevronDownNode,
  ChevronLeft as ChevronLeftNode,
  ChevronRight as ChevronRightNode,
  ChevronsDownUp as ChevronsDownUpNode,
  ChevronsUpDown as ChevronsUpDownNode,
  CircleAlert as CircleAlertNode,
  CirclePlus as CirclePlusNode,
  Clock as ClockNode,
  Copy as CopyNode,
  CornerDownRight as CornerDownRightNode,
  ExternalLink as ExternalLinkNode,
  FileText as FileTextNode,
  FolderGit2 as FolderGit2Node,
  GitPullRequest as GitPullRequestNode,
  History as HistoryNode,
  type IconNode,
  Image as ImageNode,
  KeyRound as KeyRoundNode,
  LayoutGrid as LayoutGridNode,
  Link as LinkNode,
  ListChecks as ListChecksNode,
  List as ListNode,
  LoaderCircle as LoaderCircleNode,
  LogOut as LogOutNode,
  Menu as MenuNode,
  MessageSquareText as MessageSquareTextNode,
  MessagesSquare as MessagesSquareNode,
  Monitor as MonitorNode,
  Moon as MoonNode,
  PanelLeftClose as PanelLeftCloseNode,
  PanelLeftOpen as PanelLeftOpenNode,
  Pencil as PencilNode,
  Play as PlayNode,
  Plus as PlusNode,
  RefreshCw as RefreshCwNode,
  RotateCw as RotateCwNode,
  Search as SearchNode,
  Settings2 as Settings2Node,
  Settings as SettingsNode,
  SquareTerminal as SquareTerminalNode,
  Sun as SunNode,
  Table2 as Table2Node,
  Trash2 as Trash2Node,
  TriangleAlert as TriangleAlertNode,
  Wrench as WrenchNode,
  X as XNode,
} from "lucide";
import { For, omit } from "solid-js";

export type IconProps = JSX.SvgSVGAttributes<SVGSVGElement>;

/**
 * A Lucide icon as a component, drawn at 24 by 24 in the current colour and
 * hidden from assistive technology unless it is given a name of its own.
 */
const icon = (node: IconNode) =>
  function Icon(props: IconProps) {
    const rest = omit(props, "aria-hidden");
    return (
      // biome-ignore lint/a11y/noSvgWithoutTitle: an icon is hidden from assistive technology, or named by the aria-label its caller gives
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden={
          props["aria-hidden"] ??
          (props["aria-label"] === undefined ? "true" : undefined)
        }
        {...rest}
      >
        <For each={node}>
          {([tag, attributes]) => <Dynamic component={tag} {...attributes} />}
        </For>
      </svg>
    );
  };

export const AppWindow = icon(AppWindowNode);
export const ArrowDown = icon(ArrowDownNode);
export const ArrowRight = icon(ArrowRightNode);
export const ArrowUp = icon(ArrowUpNode);
export const ArrowUpDown = icon(ArrowUpDownNode);
export const ArrowUpRight = icon(ArrowUpRightNode);
export const BookOpen = icon(BookOpenNode);
export const Box = icon(BoxNode);
export const Braces = icon(BracesNode);
export const Brain = icon(BrainNode);
export const Check = icon(CheckNode);
export const ChevronDown = icon(ChevronDownNode);
export const ChevronLeft = icon(ChevronLeftNode);
export const ChevronRight = icon(ChevronRightNode);
export const ChevronsDownUp = icon(ChevronsDownUpNode);
export const ChevronsUpDown = icon(ChevronsUpDownNode);
export const CircleAlert = icon(CircleAlertNode);
export const CirclePlus = icon(CirclePlusNode);
export const Clock = icon(ClockNode);
export const Copy = icon(CopyNode);
export const CornerDownRight = icon(CornerDownRightNode);
export const ExternalLink = icon(ExternalLinkNode);
export const FileText = icon(FileTextNode);
export const FolderGit2 = icon(FolderGit2Node);
export const GitPullRequest = icon(GitPullRequestNode);
export const History = icon(HistoryNode);
export const ImageIcon = icon(ImageNode);
export const KeyRound = icon(KeyRoundNode);
export const LayoutGrid = icon(LayoutGridNode);
export const Link = icon(LinkNode);
export const List = icon(ListNode);
export const ListChecks = icon(ListChecksNode);
export const LoaderCircle = icon(LoaderCircleNode);
export const LogOut = icon(LogOutNode);
export const Menu = icon(MenuNode);
export const MessageSquareText = icon(MessageSquareTextNode);
export const MessagesSquare = icon(MessagesSquareNode);
export const Monitor = icon(MonitorNode);
export const Moon = icon(MoonNode);
export const PanelLeftClose = icon(PanelLeftCloseNode);
export const PanelLeftOpen = icon(PanelLeftOpenNode);
export const Pencil = icon(PencilNode);
export const Play = icon(PlayNode);
export const Plus = icon(PlusNode);
export const RefreshCw = icon(RefreshCwNode);
export const RotateCw = icon(RotateCwNode);
export const Search = icon(SearchNode);
export const Settings = icon(SettingsNode);
export const Settings2 = icon(Settings2Node);
export const SquareTerminal = icon(SquareTerminalNode);
export const Sun = icon(SunNode);
export const Table2 = icon(Table2Node);
export const Trash2 = icon(Trash2Node);
export const TriangleAlert = icon(TriangleAlertNode);
export const Wrench = icon(WrenchNode);
export const X = icon(XNode);
