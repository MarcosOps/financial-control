{{- define "financial-control-investment-snapshots.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "financial-control-investment-snapshots.image" -}}
{{- $repository := required "image.repository is required" .Values.image.repository -}}
{{- if .Values.image.digest -}}
{{- printf "%s@%s" $repository .Values.image.digest -}}
{{- else -}}
{{- printf "%s:%s" $repository (required "image.tag is required when image.digest is empty" .Values.image.tag) -}}
{{- end -}}
{{- end -}}

{{- define "financial-control-investment-snapshots.labels" -}}
app.kubernetes.io/name: {{ include "financial-control-investment-snapshots.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/component: investment-snapshot
app.kubernetes.io/part-of: financial-control
app.kubernetes.io/managed-by: {{ .Release.Service }}
helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version | replace "+" "_" }}
{{- end -}}
