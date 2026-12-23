# pr-inbox

自分がレビュアーになっている PR と、人からメンションされた PR を、ターミナルに一覧で出す。

対象は open の PR で、状態を GitHub の表記で出す（`Review requested` / `Changes requested` / `Approved` / `Open` / `Draft`）。`Open` は、必須レビューの設定が無いなどで GitHub がレビュー結果を返さない PR を指す。

レビューを依頼されている PR には印を付けない。それ以外の理由で載っている PR には、次の印が付く。

- `Reviewed`: レビューを出したが、PR はまだ open
- `Mentioned`: 本文、コメント、レビューのどこかで、自分以外の人が自分をメンションした（bot によるものは除く）

## 使い方

認証済みの [gh](https://cli.github.com/)、Node.js、pnpm が必要。ブラウザで開く操作は macOS だけで動く。

```sh
pnpm install
pnpm start <org>   # org を省くと、すべての org を横断する
```

ほかのディレクトリから起動するときは、パスを渡す。

```sh
pnpm --dir <path> start <org>
```

## キー

| キー | 動作 |
| --- | --- |
| `↑` `↓` / `j` `k` | 移動 |
| `/` | 作者で絞り込む（`Enter` で確定、`Esc` で解除） |
| `s` | 状態を順に切り替える |
| `Enter` | 選択中の PR をブラウザで開く |
| `r` | 最新の情報を取り直す |
| `q` / `Ctrl+C` | 終了 |

## 制限

- 自動では更新しない。`r` で取り直す。
- メンションは、最新 50 件のコメントと 30 件のレビューから探す。
- org 名を間違えてもエラーにはならず、0 件と表示する。

## 開発

```sh
pnpm typecheck
pnpm test
```
