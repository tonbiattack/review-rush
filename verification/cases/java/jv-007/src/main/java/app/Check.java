package app;

public class Check {
    public static void main(String[] args) {
        String distinct = new String("ACTIVE");
        if (!StatusCheck.isActive(distinct)) {
            throw new AssertionError("an equal but distinct ACTIVE string must be active");
        }
        if (!StatusCheck.isActive("ACTIVE")) {
            throw new AssertionError("ACTIVE must be active");
        }
        if (StatusCheck.isActive("INACTIVE")) {
            throw new AssertionError("INACTIVE must not be active");
        }
        if (StatusCheck.isActive(null)) {
            throw new AssertionError("null must not be active");
        }
        System.out.println("OK");
    }
}
