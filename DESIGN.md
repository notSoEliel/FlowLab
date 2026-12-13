# FlowLab en movimiento

FlowLab permite probar cambios en un proceso operativo antes de aplicarlos. La portada presenta el problema general y deja experimentar sin iniciar sesión. La clínica es uno de cinco sectores y ofrece una reproducción adicional para la sustentación.

## Un sistema en tres contextos

| Contexto | Qué ayuda a entender | Composición y componentes |
| --- | --- | --- |
| Comunicación | Qué problema puede resolver el visitante | En movimiento. Titular interrogativo, figura humana y gesto de transporte. El azul ocupa el fondo y el amarillo identifica la acción principal. `MotionHero` comparte el paquete con `EmptyFlow`. |
| Explicación | Cómo avanza una unidad cuando hay recursos limitados | Planta abierta. `ModelWalkthrough` y `IndustryScene` muestran tres etapas en perspectiva común. Un botón destaca la etapa y actualiza su explicación. |
| Análisis | Cómo cambia el resultado al modificar un parámetro | Pulso. `ProcessLab` presenta una tabla de capacidades con barras y valores. El editor conserva React Flow 2D, inspector y teclado. Los resultados incluyen unidades y datos de respaldo. |

La tipografía, los contornos azul tinta, la geometría de la cinta y los acentos amarillos unen los tres contextos. La densidad cambia según la tarea. La aplicación usa Space Grotesk para titulares e IBM Plex Sans para lectura, datos y controles. El PowerPoint conserva las ilustraciones y la paleta con Arial para proyectar sin instalar fuentes.

## Recorrido y decisiones

1. La portada muestra una operaria y distintas formas de trabajo. La acción principal desplaza al laboratorio. La secundaria abre el editor. El ejemplo clínico continúa disponible en Demo.
2. Las ilustraciones isométricas son esquemas. En el laboratorio solo la etapa central cambia el número de puestos dibujados. Las demás etapas representan actividades. El texto especifica sus capacidades.
3. Al entrar al laboratorio se calculan tres alternativas con SimPy. Cambiar de sector o intervalo descarta la comparación anterior. Cambiar la capacidad selecciona el resultado ya calculado y su configuración. El editor recibe una copia editable.
4. La demo clínica sigue una traza real y mantiene el reloj al pasar de cola a cambio y resultado. La predicción del grupo es opcional y nunca altera el cálculo. Sobre fondo tinta se emplean trazos continuos y discontinuos y etiquetas explícitas.
5. La IA prepara borradores y ayuda a interpretar ejecuciones. Siempre se distingue una descripción ilustrativa de una salida del motor.

Los componentes y los criterios de revisión se detallan en [Patrones](docs/design/UI_PATTERNS.md). Las decisiones anteriores se conservan en [Evolución](docs/design/EVOLUTION.md). Los prototipos originales permanecen en el material auxiliar, fuera del paquete de ejecución.
